import { createRequire } from 'node:module'
import path from 'node:path'
import { act, type ReactElement } from 'react'
import type { Root } from 'react-dom/client'

// The shared package has no DOM renderer of its own, so borrow the web app's (same React version).
const webRequire = createRequire(path.resolve(import.meta.dirname, '../../../../apps/web/package.json'))

/** Just enough of a DOM for react-dom to run components that render no elements. */
const createContainer = (): Element => {
  const noop = () => {}
  const document = { activeElement: null, nodeType: 9, nodeName: '#document', addEventListener: noop, removeEventListener: noop }
  const container = {
    nodeType: 1,
    nodeName: 'DIV',
    tagName: 'DIV',
    namespaceURI: 'http://www.w3.org/1999/xhtml',
    ownerDocument: document,
    textContent: '',
    addEventListener: noop,
    removeEventListener: noop,
  }

  return container as unknown as Element
}

const testGlobals = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean; window?: unknown; HTMLIFrameElement?: unknown }

export const createTestRoot = () => {
  testGlobals.IS_REACT_ACT_ENVIRONMENT = true
  testGlobals.window ??= globalThis
  testGlobals.HTMLIFrameElement ??= class {}
  const { createRoot } = webRequire('react-dom/client') as { createRoot: (container: Element) => Root }
  const root = createRoot(createContainer())

  return {
    render: (element: ReactElement) => act(async () => root.render(element)),
    unmount: () => act(async () => root.unmount()),
  }
}

/** Runs `action` and lets every promise and effect it causes settle. */
export const settle = (action: () => unknown = () => {}) =>
  act(async () => {
    await action()
    await new Promise((resolve) => setTimeout(resolve, 5))
  })
