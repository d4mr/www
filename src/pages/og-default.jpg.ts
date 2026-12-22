import type { APIRoute } from "astro";
import { box, renderOg } from "../utils/og";

export const GET: APIRoute = () =>
  renderOg(
    box({ width: "100%", height: "100%", flexDirection: "column", padding: "64px 72px", color: "#fff", fontFamily: "Mona Sans" }, [
      box({ flexDirection: "column", fontSize: 84, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 0.98 }, [
        box({}, "Prithvish"),
        box({}, "Baidya"),
      ]),
      box(
        { width: 460, marginTop: 28, fontSize: 30, lineHeight: 1.35, letterSpacing: "-0.015em" },
        "Building Tangent, a browser for people who miss Arc.",
      ),
    ]),
    "src/assets/projects/tangent/room.webp",
  );
