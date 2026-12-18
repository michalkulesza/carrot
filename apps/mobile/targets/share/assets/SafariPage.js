// Safari runs this in the open page before the share extension starts (NSExtensionJavaScriptPreprocessingFile).
// It only reads the page, from an inert copy: no requests, no cookies, no changes to what the person sees.
(function () {
  // Must not exceed ShareConfig.maxPageBytes.
  var MAX_BYTES = 2 * 1024 * 1024

  // Recipe data the server reads from scripts. See clean_html_body in services/api/src/api/services/html_cleaner.py.
  var RECIPE_DATA = 'script[type="application/ld+json"], script#__POST_CONTENT__'
  // The server ignores all of these. Form fields go too, because they can hold typed text and session tokens.
  var NOISE =
    'script, style, link, template, noscript, iframe, object, embed, svg, canvas, video, audio, nav, footer, aside, ' +
    'dialog, textarea, select, meta[name*="csrf" i], meta[name*="token" i], [contenteditable]:not([contenteditable="false"])'
  var SERVINGS_INPUT = '[class*="recipe-servings" i], [aria-label*="adjust recipe servings" i]'
  var MAIN_CONTENT = ['.wprm-recipe-container', '[itemtype*="Recipe"]', 'article', 'main']
  var KEPT_ATTRIBUTES = [
    'alt', 'aria-label', 'charset', 'class', 'colspan', 'content', 'dir', 'href', 'id', 'itemprop', 'itemscope', 'itemtype',
    'lang', 'name', 'property', 'role', 'rowspan', 'scope', 'src', 'title', 'type',
  ]

  function removeAll(nodes) {
    Array.prototype.forEach.call(nodes, function (node) {
      node.remove()
    })
  }

  function removeComments(copy, root) {
    var walker = copy.createTreeWalker(root, NodeFilter.SHOW_COMMENT)
    var comments = []
    while (walker.nextNode()) comments.push(walker.currentNode)
    removeAll(comments)
  }

  function trimAttributes(element) {
    var isInput = element.localName === 'input'
    Array.prototype.slice.call(element.attributes).forEach(function (attribute) {
      var isKept = KEPT_ATTRIBUTES.indexOf(attribute.name) !== -1 || (isInput && attribute.name === 'value')
      if (!isKept || /^\s*(data|blob|javascript):/i.test(attribute.value)) element.removeAttribute(attribute.name)
    })
  }

  function byteLength(text) {
    return new TextEncoder().encode(text).length
  }

  // The first version that fits: the whole page, its main content, then only its recipe data.
  function serialize(copy, root, recipeData) {
    var body = root.querySelector('body')
    if (!body) return null

    var html = root.outerHTML
    if (byteLength(html) <= MAX_BYTES) return html

    var main = null
    MAIN_CONTENT.forEach(function (selector) {
      main = main || body.querySelector(selector)
    })

    var versions = []
    if (main) versions.push([main].concat(recipeData))
    if (recipeData.length) versions.push(recipeData)

    for (var index = 0; index < versions.length; index += 1) {
      body.textContent = ''
      versions[index].forEach(function (node) {
        body.appendChild(node)
      })
      html = root.outerHTML
      if (byteLength(html) <= MAX_BYTES) return html
    }

    return null
  }

  function readPage() {
    var copy = document.implementation.createHTMLDocument('')
    var root = copy.importNode(document.documentElement, true)
    var body = root.querySelector('body')
    var recipeData = Array.prototype.slice.call(root.querySelectorAll(RECIPE_DATA))

    // Moved out first, because it can sit inside a part that is removed.
    removeAll(recipeData)
    removeAll(root.querySelectorAll(NOISE))
    Array.prototype.forEach.call(root.querySelectorAll('input'), function (input) {
      if (!input.matches(SERVINGS_INPUT)) input.remove()
    })
    removeComments(copy, root)
    trimAttributes(root)
    Array.prototype.forEach.call(root.querySelectorAll('*'), trimAttributes)
    recipeData.forEach(function (script) {
      trimAttributes(script)
      if (body) body.appendChild(script)
    })

    return serialize(copy, root, recipeData)
  }

  function CarrotPage() {}

  CarrotPage.prototype.run = function (parameters) {
    var result = { url: document.URL }
    try {
      var html = /^https?:/i.test(document.URL) ? readPage() : null
      if (html) result.html = html
    } catch (error) {
      // The link alone is still worth importing.
    }
    parameters.completionFunction(result)
  }

  // Safari looks for this exact global name.
  window.ExtensionPreprocessingJS = new CarrotPage()
})()
