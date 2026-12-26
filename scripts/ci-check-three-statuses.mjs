#!/usr/bin/env node
// CI check (ci.yml, ADR-150): runs the three-status migration on sample leads and compares the
// result. That migration deletes and converts live showroom leads, and CI's database is empty when
// migrations are applied, so this is the only place its effect is seen. Test databases only.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import mariadb from "mariadb";

const url = new URL(process.env.DATABASE_URL ?? "");
const database = url.pathname.slice(1);
if (!/_test$/.test(database)) {
  console.error(`Refusing to run on "${database}": only a database named *_test.`);
  process.exit(1);
}
const sql = await readFile(
  new URL(
    "../prisma/migrations/20261226010000_showroom_three_statuses/migration.sql",
    import.meta.url,
  ),
  "utf8",
);

const conn = await mariadb.createConnection({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database,
  multipleStatements: true,
});

const DAY = "2001-01-01";
const OTHER_DAY = "2001-01-02";
const cleanUp = async () => {
  await conn.query("DELETE FROM ShowroomLead WHERE day IN (?, ?)", [DAY, OTHER_DAY]);
  await conn.query("DELETE FROM ShowroomVisit WHERE day IN (?, ?)", [DAY, OTHER_DAY]);
};
const lead = async (day, salesman, status, extra = {}) => {
  const { insertId } = await conn.query(
    `INSERT INTO ShowroomLead
       (day, salesman, salesmanKey, visitors, interests, status, lostReason, details, createdBy, updatedAt)
     VALUES (?, ?, ?, 1, '["sofa"]', ?, ?, ?, 'app', NOW(3))`,
    [day, salesman, salesman, status, extra.lostReason ?? null, extra.details ?? "{}"],
  );
  await conn.query("INSERT INTO ShowroomLeadEvent (leadId, toStatus, `by`) VALUES (?, ?, 'app')", [
    insertId,
    status,
  ]);
  return Number(insertId);
};
const visits = (day, salesman, n) =>
  conn.query(
    `INSERT INTO ShowroomVisit (day, salesman, salesmanKey, visitors, source, updatedAt)
     VALUES (?, ?, ?, ?, 'app', NOW(3))`,
    [day, salesman, salesman, n],
  );
const count = async (day, salesman) =>
  (
    await conn.query("SELECT visitors FROM ShowroomVisit WHERE day = ? AND salesmanKey = ?", [
      day,
      salesman,
    ])
  )[0]?.visitors;

try {
  await cleanUp();
  const sold = await lead(DAY, "a", "sold", { details: '{"advance":5000}' });
  const advance = [
    await lead(DAY, "a", "advance", { details: '{"advance":9000,"invoiceNumber":"12"}' }),
    await lead(DAY, "a", "advance"),
    await lead(DAY, "b", "advance"),
  ];
  const hot = await lead(DAY, "a", "hot");
  const oldHot = await lead(DAY, "a", "hot", { details: '{"followUp":{"waitingFor":"family"}}' });
  const browsing = await lead(DAY, "a", "browsing");
  const followUp = await lead(DAY, "a", "follow_up", { details: '{"waitingFor":"budget"}' });
  const lost = await lead(DAY, "c", "lost", { lostReason: "size" });
  await visits(DAY, "a", 7);
  await visits(DAY, "b", 1); // only an advance: the day goes
  await visits(DAY, "c", 1);
  await visits(OTHER_DAY, "a", 4); // no advance leads: untouched

  // Twice: a second run must change nothing.
  for (let run = 1; run <= 2; run += 1) {
    await conn.query(sql);
    const rows = await conn.query(
      `SELECT id, status, lostReason, JSON_VALUE(details, '$.waitingFor') AS waitingFor,
              JSON_VALUE(details, '$.advance') AS advance
       FROM ShowroomLead WHERE day = ? ORDER BY id`,
      [DAY],
    );
    const got = new Map(rows.map((r) => [Number(r.id), r]));
    assert.equal(got.size, 6, "only the advance leads are deleted");
    for (const id of advance) assert.ok(!got.has(id));
    const is = (id, status, lostReason, waitingFor) => {
      const r = got.get(id);
      assert.deepEqual([r.status, r.lostReason, r.waitingFor], [status, lostReason, waitingFor]);
    };
    is(sold, "sold", null, null);
    assert.equal(Number(got.get(sold).advance), 5000, "a Sold lead keeps its advance");
    is(hot, "follow_up", null, "other");
    is(oldHot, "follow_up", null, null); // its answer stays under followUp, which the app reads
    is(browsing, "lost", "comparing", null);
    is(followUp, "follow_up", null, "budget");
    is(lost, "lost", "size", null);

    assert.equal(await count(DAY, "a"), 5);
    assert.equal(await count(DAY, "b"), undefined);
    assert.equal(await count(DAY, "c"), 1);
    assert.equal(await count(OTHER_DAY, "a"), 4);

    const events = await conn.query(
      `SELECT leadId, fromStatus, toStatus FROM ShowroomLeadEvent
       WHERE \`by\` = 'system' AND leadId IN (?, ?, ?) ORDER BY leadId`,
      [hot, oldHot, browsing],
    );
    assert.deepEqual(
      events.map((e) => [Number(e.leadId), e.fromStatus, e.toStatus]),
      [
        [hot, "hot", "follow_up"],
        [oldHot, "hot", "follow_up"],
        [browsing, "browsing", "lost"],
      ],
    );
    const [orphans] = await conn.query(
      "SELECT COUNT(*) AS n FROM ShowroomLeadEvent WHERE leadId IN (?, ?, ?)",
      advance,
    );
    assert.equal(Number(orphans.n), 0, "deleted leads take their history with them");
  }
  console.log("Three-status migration: sample leads converted as expected.");
} finally {
  await cleanUp();
  await conn.end();
}
