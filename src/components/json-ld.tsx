// Renders structured data as <script type="application/ld+json">. `<` is escaped as \u003c so a product name or
// description containing "</script>" cannot close the tag early (the pattern recommended in the Next.js JSON-LD guide).
export default function JsonLd({ data }: { data: object | object[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}
