import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../src/api/errors'
import { joinOrEnterHousehold } from '../../src/api/joinHousehold'
import type { HouseholdOut } from '../../src/types'

const household = { id: 'h1', name: 'Home', invite_code: 'ABCD1234' } as HouseholdOut
const alreadyMember = new ApiError('Already a member of this household', 400, 'Already a member of this household')

const makeApi = (joinError: unknown, households = [household]) => ({
  joinHouseholdByCode: vi.fn(async () => {
    if (joinError) throw joinError
    return { active_household_id: 'h1' }
  }),
  listHouseholds: vi.fn(async () => households),
  switchHousehold: vi.fn(async () => {}),
})

describe('joinOrEnterHousehold', () => {
  it('only joins when the join succeeds', async () => {
    const api = makeApi(null)
    await expect(joinOrEnterHousehold(api, 'ABCD1234')).resolves.toEqual({ active_household_id: 'h1' })
    expect(api.switchHousehold).not.toHaveBeenCalled()
  })

  it('enters the household when already a member, also on repeated taps', async () => {
    const api = makeApi(alreadyMember)
    const results = await Promise.all([joinOrEnterHousehold(api, ' abcd-1234 '), joinOrEnterHousehold(api, 'ABCD1234')])
    expect(results).toEqual([{ active_household_id: 'h1' }, { active_household_id: 'h1' }])
    expect(api.switchHousehold).toHaveBeenCalledWith('h1')
  })

  it('keeps the error when the household cannot be identified', async () => {
    const api = makeApi(alreadyMember, [])
    await expect(joinOrEnterHousehold(api, 'ABCD1234')).rejects.toBe(alreadyMember)
    expect(api.switchHousehold).not.toHaveBeenCalled()
  })

  it('does not treat other failures as membership', async () => {
    const invalid = new ApiError('Invalid invite code', 404, 'Invalid invite code')
    const api = makeApi(invalid)
    await expect(joinOrEnterHousehold(api, 'NOPE0000')).rejects.toBe(invalid)
    expect(api.listHouseholds).not.toHaveBeenCalled()
  })
})
