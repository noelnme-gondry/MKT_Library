import { getAllPosts } from "@/lib/blog";
import { allToolIndexEntries } from "@/lib/toolIndex";
import Preview from "./PreviewEntry";

export default function PreviewLoader({ locale, children }) {
  const posts = getAllPosts(locale).map(({ slug, h1, tags, primaryTool }) => ({ slug, h1, tags, primaryTool }));
  const tools = allToolIndexEntries(locale).map(({ id, name, question, href, dataNeed,source,needs }) => ({
    id,
    name,
    question,
    href,
    dataNeed,
    source,needs,keywords: id==="5-18-mmm"?"MMM 마케팅 믹스 모델링 marketing mix modeling":undefined,
  }));
  return (
    <Preview locale={locale} posts={posts} tools={tools}>
      {children}
    </Preview>
  );
}
