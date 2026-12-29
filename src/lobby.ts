import { validTeams, type TeamSizes } from './game.ts'

export type Role = 'chaser' | 'runner'
export type Member = { id: number; role: Role | null; ready: boolean }
export type Lobby = { teams: TeamSizes; members: Member[] }
export type Choice = { type: 'role'; role: Role | null } | { type: 'ready'; ready: boolean }

export function available(lobby: Lobby, role: Role) {
  const capacity = role === 'chaser' ? lobby.teams.chasers : lobby.teams.runners
  return capacity - lobby.members.filter((m) => m.role === role).length
}
export function validLobby(data: unknown): data is Lobby {
  if (!data || typeof data !== 'object') return false
  const lobby = data as Lobby
  const { teams, members } = lobby
  if (
    !validTeams(teams) ||
    !Array.isArray(members) ||
    members[0]?.id !== 0 ||
    members.length > teams.chasers + teams.runners
  )
    return false
  const ids = new Set<number>()
  for (const m of members) {
    if (
      !m ||
      !Number.isInteger(m.id) ||
      m.id < 0 ||
      m.id >= teams.chasers + teams.runners ||
      ids.has(m.id) ||
      ![null, 'chaser', 'runner'].includes(m.role) ||
      typeof m.ready !== 'boolean' ||
      (m.ready && !m.role)
    )
      return false
    ids.add(m.id)
  }
  return available(lobby, 'runner') >= 0 && available(lobby, 'chaser') >= 0
}
// Only the host mutates membership. Bind the choice to the sender's channel,
// and serialize simultaneous requests for the last place on either team.
export function choose(lobby: Lobby, id: number, choice: Choice) {
  const m = lobby.members.find((m) => m.id === id)
  if (!m) return false
  if (choice.type === 'role' && !m.ready) {
    const role = choice.role
    if (role !== null && ((role !== 'chaser' && role !== 'runner') || available(lobby, role) <= 0))
      return false
    m.role = role
    return true
  }
  if (choice.type === 'ready' && m.role && typeof choice.ready === 'boolean') {
    m.ready = choice.ready
    return true
  }
  return false
}
export function canStart(lobby: Lobby) {
  return lobby.members.length >= 2 && lobby.members.every((m) => m.role && m.ready)
}
export function chaserSeats(lobby: Lobby) {
  if (!validLobby(lobby) || !canStart(lobby)) throw Error('Team selection is incomplete')
  const { teams, members } = lobby
  const ids = members.filter((m) => m.role === 'chaser').map((m) => m.id)
  for (let id = teams.chasers + teams.runners - 1; ids.length < teams.chasers; id--) {
    if (!members.some((m) => m.id === id)) ids.push(id)
  }
  return ids
}
