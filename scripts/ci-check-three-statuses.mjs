#!/usr/bin/env node
// CI check (ci.yml, ADR-150, ADR-153): runs the three-status migration, then the one deleting the
// amounts and advances, on sample leads and compares the result. They delete and convert live showroom data, and CI's database is empty when
// migrations are applied, so this is the only place their effect is seen. Test databases only.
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

const dropAmounts = await readFile(
  new URL(
    "../prisma/migrations/20261226020000_showroom_drop_amounts/migration.sql",
    import.meta.url,
  ),
  "utf8",
);

const addAmounts = await readFile(
  new URL(
    "../prisma/migrations/20261228010000_showroom_lead_amounts/migration.sql",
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
  const oldSold = await lead(DAY, "a", "sold", {
    details: '{"sold":{"amount":45000,"deliveryDate":"2001-01-09"}}',
  });
  const lost = await lead(DAY, "c", "lost", { lostReason: "size" });
  await visits(DAY, "a", 8);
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
    assert.equal(got.size, 7, "only the advance leads are deleted");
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

    assert.equal(await count(DAY, "a"), 6);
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

  // Twice again: the second run has nothing left to remove.
  for (let run = 1; run <= 2; run += 1) {
    await conn.query(dropAmounts);
    const details = new Map(
      (
        await conn.query(
          "SELECT id, CAST(details AS CHAR) AS json FROM ShowroomLead WHERE day = ?",
          [DAY],
        )
      ).map((r) => [Number(r.id), JSON.parse(r.json)]),
    );
    assert.equal(details.size, 7, "no lead is deleted");
    assert.deepEqual(details.get(sold), {}, "the advance is gone");
    assert.deepEqual(details.get(oldSold), { sold: { deliveryDate: "2001-01-09" } });
    assert.deepEqual(details.get(followUp), { waitingFor: "budget" }, "other answers stay");
    const columns = await conn.query("SHOW COLUMNS FROM ShowroomLead LIKE 'amount'");
    assert.equal(columns.length, 0, "the amount column is gone");
  }
  console.log("Drop-amounts migration: amounts and advances removed, everything else kept.");

  // Restore the final schema with ADR-154's migration (run twice to verify idempotency).
  for (let run = 1; run <= 2; run += 1) {
    await conn.query(addAmounts);
    const amountCol = await conn.query("SHOW COLUMNS FROM ShowroomLead LIKE 'amount'");
    const advanceCol = await conn.query("SHOW COLUMNS FROM ShowroomLead LIKE 'advance'");
    assert.equal(amountCol.length, 1, "the amount column exists");
    assert.equal(amountCol[0].Null, "YES", "the amount column is nullable");
    assert.equal(advanceCol.length, 1, "the advance column exists");
    assert.equal(advanceCol[0].Null, "YES", "the advance column is nullable");
    const [nonNull] = await conn.query(
      "SELECT COUNT(*) AS n FROM ShowroomLead WHERE day = ? AND (amount IS NOT NULL OR advance IS NOT NULL)",
      [DAY],
    );
    assert.equal(Number(nonNull.n), 0, "existing leads stay NULL");
  }
  console.log("Add-amounts migration: amount and advance columns added safely.");
} finally {
  // Always leave the CI test DB with ADR-154's columns intact if an earlier assertion threw.
  await conn.query(addAmounts);
  await cleanUp();
  await conn.end();
}
