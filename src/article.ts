import sanitizeHtml from 'sanitize-html'

export function cleanArticle(html: string) {
  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags,'img','figure','figcaption','u','s'],
    allowedAttributes: {a:['href','title','rel'],img:['src','alt','title','width','height','loading'],td:['colspan','rowspan'],th:['colspan','rowspan']},
    allowedSchemes: ['http','https','mailto'],
    allowProtocolRelative: false,
    transformTags: {
      h1: 'h2',
      a: (tagName, attribs) => ({tagName,attribs:{...attribs,rel:'noopener noreferrer'}}),
      img: (tagName,attribs) => ({tagName,attribs:{...attribs,loading:'lazy'}}),
    },
  })
}
