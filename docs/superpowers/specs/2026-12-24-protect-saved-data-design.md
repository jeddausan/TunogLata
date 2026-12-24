# Protect saved data

**Why:** recordings and songs exist only on the device. The browser may clear them when space runs low.

**Goals**
- Ask the browser to keep the app's storage once a recording, song file or project is saved.
- Settings shows the space used and whether it is protected.
- If it is not protected, Settings says what to do.

**Not goals:** backing up audio; any change to saved data or its format.

**Constraints:** the request never delays or breaks a save. Browsers without the Storage API show nothing new. Simple words; existing spacing rules.

**Approaches**
- Ask after a save (chosen): a browser that shows a prompt does so when it makes sense.
- Ask when the app opens: covers more people, but a prompt with no reason is easy to refuse.

**My call:** people who saved files before this change are asked when they open Settings.

The browser can refuse, and clearing site data still deletes everything.
