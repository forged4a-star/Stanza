# The rest of the app, in the spirit of the first screen

**Asked for:** "I also want the UI to be redesigned to match a bit better with the idea of the first screen. It isn't very pleasant to look at. It's functional, but not pleasant and intuitive. It has to be like those professional websites that do everything to keep your attention and do it meticulously and not in your face. Like pleasant animations, and better button layout. Not just 'here's a button, here's the label. Press and it goes.'"

Design calls are delegated ("Tell it to decide"). Everything the app can do stays, and nothing about how songs are stored changes.

## What is wrong now
The opening shows one big thing at a time, on its own background, with words doing the work. Every page behind it is the opposite: many grey boxes of equal weight, the wallpaper at full strength behind small text, a coloured stripe on the left of every card, outlined pills everywhere, and nothing that moves. Nothing says what to do first.

## The idea: you walk into the world
1. **One big thing first.** Each page opens with its name or its one main action, large. Everything else is quieter and lower.
2. **The wallpaper steps back.** Full strength on the opening and at the top of a world. It sinks as you scroll, and is faint behind pages where you read or work.
3. **Words over boxes.** Songs, stories and settings are lines of type with room around them. A filled panel means "this is one object you can pick up", not "here is another row".
4. **Three weights of button.** One filled action per view; soft-filled for the rest; plain words for the least. Tools that belong together sit in one control.
5. **Movement explains.** It shows where a thing came from, what changed, and that a touch was felt. Nothing loops behind work, nothing makes you wait.

## Motion
| What | How |
|---|---|
| Press anything | sinks about 5 px whatever its size, springs back |
| Arriving on a page | the title settles, then the parts rise 14 px in order, 45 ms apart, the first eight only; all done within 0.6 s and usable from the first frame |
| Opening screen | names, wallpaper and small print move at different speeds as you scroll; the wallpaper of the panel in view drifts very slowly |
| Into a world | the name you pressed travels up from where it was |
| Scrolling a world | the wallpaper sinks, and the name reappears small in the bar |
| Choosing (tabs, segments, switches) | the marker slides to the new choice, with a light tick on the phone |
| Switching song tabs | the new page rises in |
| Between worlds | wallpapers cross-fade |
| Numbers and bars | bars and rings fill to their value |
| Sheets, dialogs, messages | dim fades in while the sheet springs up; dialogs grow from 96%; messages slide up |

If the phone is set to reduce motion, everything appears in place at once and nothing drifts. Android's own "remove animations" does this too.

Not doing: bouncing, confetti, looping attention-getters, sounds, streak nagging, anything that delays a tap.

## Screens
- **World:** full-height welcome (name, counts, one filled "continue" with the song's name and its first line), a single row of making tools, then songs as large type with a progress line, then story, comics, people, ideas, shows, tidying up.
- **Song:** back, the title, save state. Writing tools become one quiet row without outlines. The tab bar's marker slides.
- **Music › Play:** one transport at the top: play in the middle, tempo and tap either side, loop and click under it. Then what to play, sound, pattern. Band and piano become two panels at the end.
- **Songs:** search first, filters quiet, songs as type.
- **Learn:** the next lesson is the page's one big thing. Lessons run down a line that fills in as you finish them.
- **Play, Settings, Appearance and the rest:** the shared pieces carry the change; settings are grouped into panels.

## Limits
No new native modules (React Native's own `Animated` on the native driver, and `expo-haptics`, already there). Every testID stays. Text contrast stays as tested. One place for all timing: `src/ui/motion.tsx`.

## Approaches considered
- **Restyle colours and corners only:** quick, but the complaint is about hierarchy and stillness, not colour.
- **Add the Reanimated library:** nicer gestures, but a native module in an app that is already on phones, and nothing here needs it.
- **Rebuild the shared pieces and relay the main pages (chosen):** 137 pressable things and 50-odd pages improve from one place, and the pages with the worst hierarchy are laid out again.

## Order of work
1. `motion.tsx`: timings, `Rise`, `Fill`, reduced motion, `Pressable` that sinks. Used everywhere except piano keys and other instant controls.
2. Shared pieces: buttons, chips, segments, switches, lists, fields, sheets, dialogs, wallpaper.
3. Opening, world. 4. Song and its tabs. 5. Songs, Learn, Play, Settings, the rest.
6. Browser checks for movement and reduced motion; all suites; photographs on phone and wide, light and dark; a new APK.
