.pragma library

var maxResponseBytes = 524288
var maxDisplayCharacters = 50000
var maxFeedItems = 14
var maxItemBytes = 65536

function readingUrl() {
  return "https://bible.usccb.org/readings.rss"
}

function decodeEntity(entity) {
  var lowerEntity = String(entity || "").toLowerCase()
  if (lowerEntity === "nbsp" || lowerEntity === "#160") return " "
  if (lowerEntity === "amp") return "&"
  if (lowerEntity === "quot") return "\""
  if (lowerEntity === "#39" || lowerEntity === "apos") return "'"
  if (lowerEntity === "lt") return "<"
  if (lowerEntity === "gt") return ">"

  var radix = lowerEntity.charAt(1) === "x" ? 16 : 10
  var digits = lowerEntity.charAt(0) === "#" ? lowerEntity.slice(radix === 16 ? 2 : 1) : ""
  if (digits === "" || digits.length > 8) return "&" + entity + ";"

  var codepoint = 0
  for (var index = 0; index < digits.length; index++) {
    var digit = digits.charCodeAt(index)
    var value = digit >= 48 && digit <= 57 ? digit - 48
      : digit >= 97 && digit <= 102 ? digit - 87 : -1
    if (value < 0 || value >= radix) return "&" + entity + ";"
    codepoint = codepoint * radix + value
  }
  return codepoint > 0 && codepoint <= 65535 ? String.fromCharCode(codepoint) : "&" + entity + ";"
}

function decodeEntities(value) {
  var source = String(value || "")
  var output = []
  for (var cursor = 0; cursor < source.length; cursor++) {
    if (source.charAt(cursor) !== "&") {
      output.push(source.charAt(cursor))
      continue
    }

    var end = cursor + 1
    while (end < source.length && end - cursor <= 12 && source.charAt(end) !== ";") end += 1
    if (end >= source.length || source.charAt(end) !== ";") {
      output.push("&")
      continue
    }
    output.push(decodeEntity(source.slice(cursor + 1, end)))
    cursor = end
  }
  return output.join("")
}

function firstRssDescription(source) {
  var items = rssItemBlocks(source, 1)
  return items.length > 0 ? rssElementContent(items[0], "description") : ""
}

function tagBoundary(character) {
  return character === ">" || character === "/" || character === " "
    || character === "\t" || character === "\r" || character === "\n"
}

function openingTagEnd(lowerSource, start, name) {
  var afterName = start + name.length + 1
  if (!tagBoundary(lowerSource.charAt(afterName))) return -1
  return lowerSource.indexOf(">", afterName)
}

// Extract a bounded number of complete RSS items without a feed-wide regex.
// A malformed opening item with no closing tag ends the scan once, instead of
// allocating and repeatedly scanning every apparent item in the response.
function rssItemBlocks(value, limit) {
  var source = String(value || "").slice(0, maxResponseBytes)
  var lowerSource = source.toLowerCase()
  var itemName = "item"
  var openTag = "<" + itemName
  var closeTag = "</" + itemName + ">"
  var blocks = []
  var cursor = 0
  var scanned = 0
  var maximum = Math.max(0, Math.min(maxFeedItems, Number(limit) || 0))

  while (blocks.length < maximum && scanned < maximum && cursor < lowerSource.length) {
    var start = lowerSource.indexOf(openTag, cursor)
    if (start < 0) break
    var openEnd = openingTagEnd(lowerSource, start, itemName)
    if (openEnd < 0) break
    var closeStart = lowerSource.indexOf(closeTag, openEnd + 1)
    if (closeStart < 0) break

    var end = closeStart + closeTag.length
    scanned += 1
    if (end - start <= maxItemBytes) blocks.push(source.slice(start, end))
    cursor = end
  }

  return blocks
}

function rssElementContent(value, name) {
  var source = String(value || "")
  var lowerSource = source.toLowerCase()
  var elementName = String(name || "").toLowerCase()
  var openTag = "<" + elementName
  var closeTag = "</" + elementName + ">"
  var cursor = 0

  while (cursor < lowerSource.length) {
    var start = lowerSource.indexOf(openTag, cursor)
    if (start < 0) return ""
    var openEnd = openingTagEnd(lowerSource, start, elementName)
    if (openEnd >= 0) {
      var closeStart = lowerSource.indexOf(closeTag, openEnd + 1)
      return closeStart < 0 ? "" : source.slice(openEnd + 1, closeStart)
    }
    cursor = start + openTag.length
  }

  return ""
}

function rssField(source, name) {
  return normalizeText(markupToPlainText(decodeEntities(rssElementContent(source, name))))
}

function safeUsccbLink(value) {
  var link = String(value || "").trim()
  var approvedPrefix = "https://bible.usccb.org/"
  return link.slice(0, approvedPrefix.length).toLowerCase() === approvedPrefix ? link : ""
}

function isMarkupBreak(name) {
  return name === "br" || name === "p" || name === "div" || name === "li"
    || name === "h1" || name === "h2" || name === "h3" || name === "h4"
    || name === "h5" || name === "h6" || name === "section" || name === "article"
}

function markupTag(source, start, end) {
  var cursor = start + 1
  var closing = source.charAt(cursor) === "/"
  if (closing) cursor += 1
  while (cursor < end && (source.charAt(cursor) === " " || source.charAt(cursor) === "\t" || source.charAt(cursor) === "\n" || source.charAt(cursor) === "\r")) cursor += 1
  var nameStart = cursor
  while (cursor < end) {
    var code = source.charCodeAt(cursor)
    if (!((code >= 97 && code <= 122) || (code >= 48 && code <= 57))) break
    cursor += 1
  }
  return { name: source.slice(nameStart, cursor), closing: closing }
}

// Flatten markup in one forward pass. A missing closing angle bracket ends
// parsing instead of retrying a search from every apparent opening bracket.
function markupToPlainText(value) {
  var source = String(value || "")
  var lowerSource = source.toLowerCase()
  var output = []
  var cursor = 0

  while (cursor < source.length) {
    var start = source.indexOf("<", cursor)
    if (start < 0) {
      output.push(source.slice(cursor))
      break
    }
    if (start > cursor) output.push(source.slice(cursor, start))

    var end = source.indexOf(">", start + 1)
    if (end < 0) break
    var tag = markupTag(lowerSource, start, end)
    if (!tag.closing && (tag.name === "script" || tag.name === "style")) {
      var closingStart = lowerSource.indexOf("</" + tag.name, end + 1)
      if (closingStart < 0) break
      var closingEnd = lowerSource.indexOf(">", closingStart + tag.name.length + 2)
      if (closingEnd < 0) break
      cursor = closingEnd + 1
      output.push(" ")
      continue
    }

    output.push(isMarkupBreak(tag.name) ? "\n" : " ")
    cursor = end + 1
  }
  return output.join("")
}

function normalizeText(value) {
  var source = String(value || "")
  var output = []
  var pendingSpace = false
  var pendingNewlines = 0

  for (var cursor = 0; cursor < source.length; cursor++) {
    var character = source.charAt(cursor)
    if (character === "\r") continue
    if (character === "\n") {
      pendingSpace = false
      if (output.length > 0) pendingNewlines = Math.min(2, pendingNewlines + 1)
      continue
    }
    if (character === " " || character === "\t") {
      if (output.length > 0 && pendingNewlines === 0) pendingSpace = true
      continue
    }
    while (pendingNewlines > 0) {
      output.push("\n")
      pendingNewlines -= 1
    }
    if (pendingSpace) output.push(" ")
    pendingSpace = false
    output.push(character)
  }
  return output.join("").trim()
}

function stripMarkdown(value) {
  var source = String(value || "")
  var output = []
  var linkLabel = []
  var state = "text"
  var lineStart = true

  for (var cursor = 0; cursor < source.length; cursor++) {
    var character = source.charAt(cursor)
    if (state === "label") {
      if (character === "]") state = "after-label"
      else linkLabel.push(character)
      continue
    }
    if (state === "after-label") {
      if (character === "(") {
        state = "target"
        continue
      }
      output.push("[" + linkLabel.join("") + "]")
      linkLabel = []
      state = "text"
    }
    if (state === "target") {
      if (character === ")") {
        output.push(linkLabel.join(""))
        linkLabel = []
        state = "text"
      }
      continue
    }

    if (lineStart && character === "#") {
      var markerEnd = cursor
      while (markerEnd < source.length && source.charAt(markerEnd) === "#" && markerEnd - cursor < 6) markerEnd += 1
      if (markerEnd > cursor && (source.charAt(markerEnd) === " " || source.charAt(markerEnd) === "\t")) {
        while (markerEnd < source.length && (source.charAt(markerEnd) === " " || source.charAt(markerEnd) === "\t")) markerEnd += 1
        cursor = markerEnd - 1
        continue
      }
    }
    if (character === "[") {
      state = "label"
      linkLabel = []
      continue
    }
    if (character !== "*" && character !== "_" && character !== "`") output.push(character)
    lineStart = character === "\n"
  }

  if (state === "label") output.push("[" + linkLabel.join(""))
  else if (state === "after-label") output.push("[" + linkLabel.join("") + "]")
  else if (state === "target") output.push(linkLabel.join(""))
  return output.join("")
}

function readingText(html) {
  var source = String(html || "").slice(0, maxResponseBytes)
  if (source === "") return ""

  // The RSS feed's first item is today's reading. Its description is escaped
  // HTML, so decode it before flattening the content into safe plain text.
  var rssDescription = firstRssDescription(source)
  if (rssDescription !== "") source = rssDescription
  source = normalizeText(markupToPlainText(decodeEntities(source)))

  var start = source.indexOf("Daily Readings")
  if (start >= 0) source = source.slice(start)
  var end = source.indexOf("Lectionary for Mass")
  if (end >= 0) source = source.slice(0, end)

  // The fallback returns Markdown. Keep its human-readable content while
  // dropping metadata, link targets, and presentation-only characters.
  var markdownStart = source.indexOf("Markdown Content:")
  if (markdownStart >= 0) source = source.slice(markdownStart + "Markdown Content:".length)
  source = stripMarkdown(source)

  return source.slice(0, maxDisplayCharacters).trim()
}

function readingSections(html) {
  var lines = readingText(html).split("\n")
  function sectionHeader(line) {
    var source = String(line || "").trim()
    var lowerSource = source.toLowerCase()
    var headings = [
      { prefix: "reading ii", title: "Reading II" },
      { prefix: "reading i", title: "Reading I" },
      { prefix: "reading 2", title: "Reading II" },
      { prefix: "reading 1", title: "Reading I" },
      { prefix: "responsorial psalm", title: "Responsorial Psalm" },
      { prefix: "alleluia", title: "Alleluia" },
      { prefix: "gospel", title: "Gospel" }
    ]
    for (var headingIndex = 0; headingIndex < headings.length; headingIndex++) {
      var heading = headings[headingIndex]
      if (lowerSource.slice(0, heading.prefix.length) !== heading.prefix) continue
      var next = lowerSource.charAt(heading.prefix.length)
      if (next !== "" && next !== " " && next !== "\t" && next !== "," && next !== ":") continue
      return { heading: heading.title, citation: source.slice(heading.prefix.length).trim() }
    }
    return null
  }
  var sections = []
  var current = null

  for (var index = 0; index < lines.length; index++) {
    var line = String(lines[index] || "").trim()
    var header = sectionHeader(line)
    if (header) {
      if (current && current.body.length > 0) sections.push(current)
      current = { heading: header.heading, citation: header.citation, body: [] }
    } else if (current) {
      current.body.push(line)
    }
  }

  if (current && current.body.length > 0) sections.push(current)
  for (var sectionIndex = 0; sectionIndex < sections.length; sectionIndex++)
    sections[sectionIndex].text = normalizeText(sections[sectionIndex].body.join("\n"))

  return sections.filter(function(section) { return section.text !== "" })
}

function feedItems(xml) {
  var source = String(xml || "").slice(0, maxResponseBytes)
  var matches = rssItemBlocks(source, maxFeedItems)
  var items = []

  for (var index = 0; index < matches.length && items.length < maxFeedItems; index++) {
    var item = matches[index]
    var sections = readingSections(item)
    var link = safeUsccbLink(rssField(item, "link"))
    var title = rssField(item, "title").slice(0, 240)
    var published = rssField(item, "pubDate").slice(0, 96)
    if (sections.length === 0 || link === "" || title === "") continue
    items.push({
      key: link,
      title: title,
      link: link,
      published: published,
      sections: sections
    })
  }

  return items
}

function safeCachedItems(value) {
  if (!(value instanceof Array)) return []
  var items = []
  for (var index = 0; index < value.length && items.length < maxFeedItems; index++) {
    var item = value[index]
    if (!item || typeof item !== "object") continue
    var key = safeUsccbLink(item.key)
    var link = safeUsccbLink(item.link)
    var title = String(item.title || "").slice(0, 240)
    var published = String(item.published || "").slice(0, 96)
    if (key === "" || link === "" || title === "" || !(item.sections instanceof Array)) continue
    var sections = []
    for (var sectionIndex = 0; sectionIndex < item.sections.length && sections.length < 6; sectionIndex++) {
      var section = item.sections[sectionIndex]
      if (!section || typeof section !== "object") continue
      var heading = String(section.heading || "").slice(0, 80)
      var citation = String(section.citation || "").slice(0, 160)
      var text = String(section.text || "").slice(0, maxDisplayCharacters)
      if (heading !== "" && text !== "") sections.push({ heading: heading, citation: citation, text: text })
    }
    if (sections.length > 0) items.push({ key: key, link: link, title: title, published: published, sections: sections })
  }
  return items
}
