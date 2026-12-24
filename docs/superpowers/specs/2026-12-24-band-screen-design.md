# Band screen

**Why:** the mixer should be its own tool and feel like a hardware mixer, with each member's input and output.

A **Band** tab holds connecting, permissions, recording and the mixer. Each member has a channel strip: input, output, pad, low cut, gain, high, mid, low, reverb (FX), pan, peak light and volume. The selected member also gets the preset, 10-band EQ, compressor and delay test.

A strip shapes what that member hears on their own device. Sound isn't sent between devices, so there is no aux send or summed mix, and recordings stay raw. Output can only be picked where the browser allows it (`AudioContext.setSinkId`). The leader's changes need the member's permission, and switching it off puts their own settings back.
