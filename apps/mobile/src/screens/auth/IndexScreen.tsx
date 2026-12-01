import { useEffect, useState } from 'react'
import { Redirect, type Href } from 'expo-router'
import { readLandingSeen } from '../../storage/authLanding'

const LANDING: Href = '/(auth)/landing'
const WELCOME: Href = '/(auth)/welcome'

const IndexScreen = () => {
  const [seen, setSeen] = useState<boolean | null>(null)

  useEffect(() => {
    void readLandingSeen().then(setSeen)
  }, [])

  if (seen === null) return null

  return <Redirect href={seen ? WELCOME : LANDING} />
}

export default IndexScreen
