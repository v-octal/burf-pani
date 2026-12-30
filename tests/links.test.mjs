import test from 'node:test'
import assert from 'node:assert/strict'
import { gameLink, linkCode } from '../src/links.ts'
import { readCode } from '../src/peer.ts'

const page = 'https://game.test/burf-pani/'
const key = '1234567890abcdef12345678'
const sdp =
  'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1 1 udp 1 device.local 5678 typ host\r\n'
const invite = 'BP2-invite.' + key + '.' + btoa(sdp)
const reply = 'BP2-reply.' + key + '.' + btoa(sdp)

test('links carry only the new exchange in a fragment, preserve the subpath and round trip exactly', () => {
  for (const [raw, kind, online, action] of [
    [invite, 'invite', true, 'join'],
    [invite, 'invite', false, 'lan'],
    [reply, 'reply', false, 'reply'],
  ]) {
    const link = gameLink(page + '?old=1#old', raw, online)
    assert.ok(link.startsWith(page + '#' + action + '='))
    assert.match(new URL(link).hash, /^#\w+=[\w.-]+$/)
    assert.equal(linkCode(link, kind), raw)
    assert.equal(linkCode(new URL(link).hash, kind), raw)
    assert.equal(linkCode(raw, kind), raw)
    assert.deepEqual(readCode(linkCode(link, kind), kind, key), { key, sdp })
  }
})
test('offline and localhost share links target the deployed game without leaking local paths', () => {
  for (const from of [
    'file:///private/folder/Burf-Pani.html',
    'http://localhost:5173/',
    'http://127.0.0.1:5173/',
  ]) {
    const link = gameLink(from, invite, true)
    assert.ok(link.startsWith('https://v-viii.com/burf-pani/#join='))
    assert.equal(linkCode(link, 'invite'), invite)
  }
})
test('wrong, broken and oversized links are rejected before joining', () => {
  const link = gameLink(page, invite, true)
  assert.throws(() => linkCode(link, 'reply'))
  assert.throws(() => linkCode(link.slice(0, -16), 'invite'))
  assert.throws(() => linkCode(link + 'x'.repeat(32000), 'invite'))
  assert.throws(() => linkCode('#join=' + key + '.zzz.abc', 'invite'))
  assert.throws(() => linkCode('#reply=malformed', 'reply'))
  assert.throws(() => readCode(linkCode(gameLink(page, reply, true), 'reply'), 'reply', 'b'.repeat(24)))
})

test('release-tagged invitations bypass stale game caches without forwarding unrelated parameters', () => {
  const link = gameLink(page + '?v=abc4567&name=private', invite, true)
  assert.equal(new URL(link).search, '?v=abc4567')
  assert.equal(linkCode(link, 'invite'), invite)
  assert.equal(new URL(gameLink(page + '?v=private', invite, true)).search, '')
})
