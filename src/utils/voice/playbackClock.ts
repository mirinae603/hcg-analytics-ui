// The bookkeeping behind the live conversation's player (streamPlayer.ts): when each piece
// of the assistant's voice is due to play, and how much of each reply has been heard. Pure
// numbers in the AudioContext's own clock (seconds), so it is tested under Node
// (tests/voice/playbackClock.test.mjs).
//
// Pieces of a reply arrive faster than they play (the server sends about six times real
// time), so each is scheduled to start where the one before it ends. A piece that arrives
// with nothing queued starts a little ahead (the lead), so the next piece is there before it
// is needed rather than leaving a gap.
//
// When the user talks over the assistant, every reply still to be heard is discarded and the
// server is told how much of each was played, to the millisecond, so its record of the
// conversation holds only what the user actually heard.

/** How much of a reply was heard before it was cut off; 0 for one still queued. */
export type ReplyPlayed = { reply: number; ms: number };

type Piece = { id: number; reply: number; start: number; end: number };

export type PlaybackClock = {
  /** Schedules a piece `seconds` long for `reply`, given the clock's time now; returns its
   *  id and when it starts. */
  schedule(reply: number, now: number, seconds: number): { id: number; at: number };
  /** The piece has finished playing. */
  ended(id: number): void;
  /** The server has sent the whole of this reply. */
  complete(reply: number): void;
  /** Nothing is playing or queued, and every reply that played has been sent in full. */
  idle(): boolean;
  /** The reply most recently scheduled; null before any. */
  lastReply(): number | null;
  /** Discards everything still to be heard: every reply not yet finished, with how much of
   *  it was played by `now`, oldest first. Forgets them all. */
  discard(now: number): ReplyPlayed[];
  /** Discards one reply; returns the ids of its pieces still scheduled. */
  drop(reply: number): number[];
};

export function createPlaybackClock(leadSeconds: number): PlaybackClock {
  let pieces: Piece[] = [];
  /** Replies with audio not yet heard in full, with the seconds of their finished pieces. */
  const open = new Map<number, { heard: number; complete: boolean }>();
  let nextStart = 0;
  let nextId = 1;
  let last: number | null = null;

  /** A reply is done with once it has been sent in full and none of it is still queued. */
  const settle = (reply: number) => {
    const r = open.get(reply);
    if (r?.complete && !pieces.some((p) => p.reply === reply)) open.delete(reply);
  };

  return {
    schedule(reply, now, seconds) {
      const at = nextStart > now ? nextStart : now + leadSeconds;
      const id = nextId++;
      pieces.push({ id, reply, start: at, end: at + seconds });
      nextStart = at + seconds;
      if (!open.has(reply)) open.set(reply, { heard: 0, complete: false });
      last = reply;
      return { id, at };
    },
    ended(id) {
      const p = pieces.find((x) => x.id === id);
      if (!p) return;
      pieces = pieces.filter((x) => x !== p);
      const r = open.get(p.reply);
      if (r) r.heard += p.end - p.start;
      settle(p.reply);
    },
    complete(reply) {
      const r = open.get(reply);
      if (!r) return;
      r.complete = true;
      settle(reply);
    },
    idle: () => pieces.length === 0 && open.size === 0,
    lastReply: () => last,
    discard(now) {
      const out: ReplyPlayed[] = [];
      for (const [reply, r] of open) {
        let heard = r.heard;
        for (const p of pieces) {
          if (p.reply === reply) heard += Math.min(Math.max(now - p.start, 0), p.end - p.start);
        }
        out.push({ reply, ms: Math.round(heard * 1000) });
      }
      pieces = [];
      open.clear();
      nextStart = 0;
      return out;
    },
    drop(reply) {
      const ids = pieces.filter((p) => p.reply === reply).map((p) => p.id);
      pieces = pieces.filter((p) => p.reply !== reply);
      open.delete(reply);
      // Later pieces keep their places; with nothing left the next piece starts afresh.
      nextStart = pieces.length ? pieces[pieces.length - 1].end : 0;
      return ids;
    },
  };
}
