"use client";
// Hero slides (ADR-039): the homepage slider's 2:1 banners, shown in this order. Previews are 2:1
// like the site (ADR-133), numbered, with the desktop menu strip shaded (ADR-141).
import {
  deleteHeroSlideAction,
  moveHeroSlideAction,
  updateHeroSlideAltAction,
  uploadHeroSlideAction,
} from "@/server/actions/home.actions";
import type { AdminHeroSlide } from "@/server/services/home-admin.service";
import { PhotoManager, type PhotoActions } from "../PhotoManager";

const actions: PhotoActions = {
  upload: (file) => {
    const formData = new FormData();
    formData.set("file", file);
    return uploadHeroSlideAction(formData);
  },
  setAlt: updateHeroSlideAltAction,
  move: moveHeroSlideAction,
  remove: deleteHeroSlideAction,
};

export function HeroSlides({ slides, max }: { slides: AdminHeroSlide[]; max: number }) {
  return (
    <PhotoManager
      images={slides}
      max={max}
      actions={actions}
      aspect="aspect-[2/1]"
      itemLabel="slide"
      slidePreview
      limitMessage={`Up to ${max} slides.`}
      emptyMessage="No slides yet. Until you add one, the homepage shows a text heading on a plain background."
      deleteDescription="The slide is removed from the homepage. This can't be undone."
    />
  );
}
