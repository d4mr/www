import type { APIRoute, GetStaticPaths } from "astro";
import { getAllPosts } from "../../utils/posts";
import { box, renderOg } from "../../utils/og";

export const getStaticPaths: GetStaticPaths = async () =>
  (await getAllPosts()).map((post) => ({
    params: { slug: post.id },
    props: { title: post.data.title, description: post.data.description },
  }));

export const GET: APIRoute = ({ props }) => {
  const { title, description } = props as { title: string; description: string };
  const size = title.length > 60 ? 62 : title.length > 40 ? 70 : 80;

  return renderOg(
    box(
      {
        width: "100%",
        height: "100%",
        flexDirection: "column",
        padding: "64px 72px",
        backgroundColor: "#f1f4f2",
        color: "#17211c",
        fontFamily: "Mona Sans",
      },
      [
        box({ maxWidth: 1000, fontSize: size, fontWeight: 600, lineHeight: 1.08, letterSpacing: "-0.035em" }, title),
        box({ maxWidth: 900, marginTop: 28, fontSize: 32, lineHeight: 1.4, letterSpacing: "-0.012em", color: "#55625c" }, description),
        box({ marginTop: "auto", alignItems: "center", justifyContent: "space-between", fontSize: 30 }, [
          box({ fontWeight: 600, letterSpacing: "-0.03em" }, "d4mr.com"),
          box({ fontFamily: "Noto Sans JP", color: "#1b6a4d" }, "四"),
        ]),
      ],
    ),
  );
};
