# Delay test for hearing each other

**Why:** decide from a measurement whether players can hear each other through the app.

The leader picks a player in the band mixer. The leader sends eight short beeps as live sound, the player's device sends them straight back, and the leader times them. Half the round trip is the travel time. Each device's own input and output delay (the sound delay check, saved as `delay`) is added when both have it.

Verdict: up to 30 ms good, up to 45 ms slower songs only, above that too late. No microphone is used and nothing is played aloud.
