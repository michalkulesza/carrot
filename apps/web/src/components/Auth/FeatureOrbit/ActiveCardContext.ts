import { createContext } from 'react'

/** Whether a card is the front one; hidden cards pause their demo animations. */
export const ActiveCardContext = createContext(true)
