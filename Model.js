.pragma library

var maxResponseBytes = 524288
var maxDisplayCharacters = 50000
var maxFeedItems = 14
var maxItemBytes = 65536

function readingUrl() {
  return "https://bible.usccb.org/readings.rss"
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, function(_, decimal) { return String.fromCharCode(Number(decimal)) })
    .replace(/&#x([0-9a-f]+);/gi, function(_, hex) { return String.fromCharCode(parseInt(hex, 16)) })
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
  var match = String(source || "").match(new RegExp("<" + name + "\\b[^>]*>([\\s\\S]*?)<\\/" + name + ">", "i"))
  return match ? decodeEntities(match[1]).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : ""
}

function safeUsccbLink(value) {
  var link = String(value || "").trim()
  return /^https:\/\/bible\.usccb\.org\//i.test(link) ? link : ""
}

function readingText(html) {
  var source = String(html || "").slice(0, maxResponseBytes)
  if (source === "") return ""

  // The RSS feed's first item is today's reading. Its description is escaped
  // HTML, so decode it before flattening the content into safe plain text.
  var rssDescription = firstRssDescription(source)
  if (rssDescription !== "") source = decodeEntities(rssDescription)

  // Drop non-reading content before tags become text. The remaining markup is
  // flattened into plain text and is always shown in a Text.PlainText sink.
  source = source
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/?(?:br|p|div|li|h[1-6]|section|article)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, " ")

  source = decodeEntities(source)
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

  var start = source.indexOf("Daily Readings")
  if (start >= 0) source = source.slice(start)
  var end = source.indexOf("Lectionary for Mass")
  if (end >= 0) source = source.slice(0, end)

  // The fallback returns Markdown. Keep its human-readable content while
  // dropping metadata, link targets, and presentation-only characters.
  var markdownStart = source.indexOf("Markdown Content:")
  if (markdownStart >= 0) source = source.slice(markdownStart + "Markdown Content:".length)
  source = source
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1")
    .replace(/(^|\n)#{1,6}\s*/g, "$1")
    .replace(/[*_`]/g, "")

  return source.slice(0, maxDisplayCharacters).trim()
}

function readingSections(html) {
  var lines = readingText(html).split("\n")
  var headingPatterns = [
    { expression: /^Reading\s+(?:I|1)\b\s*(.*)$/i, title: "Reading I" },
    { expression: /^Reading\s+(?:II|2)\b\s*(.*)$/i, title: "Reading II" },
    { expression: /^Responsorial Psalm\b\s*(.*)$/i, title: "Responsorial Psalm" },
    { expression: /^Alleluia\b\s*(.*)$/i, title: "Alleluia" },
    { expression: /^Gospel\b\s*(.*)$/i, title: "Gospel" }
  ]

  function sectionHeader(line) {
    for (var patternIndex = 0; patternIndex < headingPatterns.length; patternIndex++) {
      var pattern = headingPatterns[patternIndex]
      var match = line.match(pattern.expression)
      if (match) return { heading: pattern.title, citation: String(match[1] || "").trim() }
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
    sections[sectionIndex].text = sections[sectionIndex].body.join("\n").replace(/\n{3,}/g, "\n\n").trim()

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
