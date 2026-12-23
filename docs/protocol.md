# Display protocol v1

The display is a WebSocket server; the Display Hub app is the client. The app
draws every picture and the display only shows pixels. Message shapes live in
`packages/core/src/protocol/messages.ts`; the C++ side is `firmware/lib/hub`.
Both are tested against `packages/core/protocol-vectors.json`.

## Finding a display

The display advertises `_displayhub._tcp` over mDNS on port 7780 with a TXT
record `id=<mac>`. The endpoint is `ws://<host>:7780/ws`. An address can also be
typed in. Traffic is not encrypted, and that includes the
token at the moment of pairing: use it on a network you
trust. Upgrades that carry an `Origin` header are refused, so a web page cannot reach a display.

## Session

JSON text messages, each with a `t` field. Unknown messages are ignored.

1. On connect the display sends `hello` (id, panel, buttons, `paired`,
   `maxStrip`, and a random `nonce` for this connection).
2. A new app sends `pair`. The display shows a random 6-digit code and answers
   `pairing`. The app sends `code`; the display stores a new random 128-bit token,
   answers `paired`, and the link is authenticated: `ready` follows.
   Each wrong code is answered with `denied: code`. The third one, or 60 seconds,
   ends the attempt; a code sent after that gets `denied: expired`. Closing the link
   also ends it. A new `pair` shows a new code. Wrong codes are counted across attempts
   and links until one succeeds: after every third, `pair` gets `denied: busy` for 30 seconds.
3. A known app sends `auth` with its own random nonce and a proof that it knows the token:
   HMAC-SHA256, keyed by the token's 32 hex characters, of `app:<display nonce>:<app nonce>`.
   The display answers `ready` with the same HMAC of `display:<display nonce>:<app nonce>`, or
   `denied: token`. The app drops a display whose proof is wrong, so the token is sent only
   once, when pairing.
4. A paired display refuses `pair` with `denied: paired`. To pair again, remove the
   display in the app, or hold its buttons while it starts.
5. One authenticated app at a time: the newest one wins and the older link is closed.
   Anything but `pair`, `code`, `auth` and `ping` on an unauthenticated link gets
   `denied: auth`.

6. A `pair` from another link takes over: the older attempt gets `denied: expired`.
   After `unpair` the display forgets its token and closes the link, keeping its
   picture. A strip on an unauthenticated link gets `denied: auth`.

The app sends `ping` every 10 seconds and drops the link after 25 seconds of
silence. The display sends `status` on `ready` and every 30 seconds, and `button`
for each gesture.

## Frames

Binary messages carry strips of full-width rows: an 8-byte little-endian header
(`type`=1, `flags` bit 0 = last strip, `seq` u16, `y` u16, `rows` u16) and pixels in
`rgb565` (big-endian) or, on e-ink, `mono1` (MSB first, 1 = white). A message never
exceeds `maxStrip`, so a display without PSRAM needs no full frame in memory.
Rows that did not change may be left out; after a (re)connect the first frame is
complete. The display answers `shown` once the last strip is on the panel, and the
app sends no other frame before that. A strip with a wrong size or out-of-range
rows is dropped and answered with `error`.
When the dropped strip was the last one no `shown` follows; the app gives up after
15 seconds, reconnects and sends a whole frame.

The display keeps its last picture when the app goes away.
