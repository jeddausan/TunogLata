# Play together

**Why:** a band, or one person with a phone and a laptop, can keep the same click and song, and copy songs across.

**Connecting:** one device shows a 6-digit code, the others type it. PeerJS's free public service introduces them; no account, key or database. Data then goes device to device (or through PeerJS's relay when they can't reach each other).

**Band mode:** the leader's metronome (tempo, beats, start, stop) and the song open in stage or setlist mode. Followers keep their own volume, click sound and saved settings. The leader sends where its next beat falls twice a second; followers line up to it, so tempo changes, drift and late joiners are covered.

**Send my stuff:** songs, setlists and grooves. The receiver is asked first. Nothing is replaced: identical items are skipped, and a changed item arrives as a copy. Everything received goes through `clean()`.

**Approaches:** Supabase Realtime (rejected: Jed wants no database). QR codes (no service, but two scans per pair).

**Limits:** needs internet to pair. A 6-digit code can be guessed, so the leader sees how many devices joined, and nothing is saved without a tap.
