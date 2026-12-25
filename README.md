# BounceDraw

Makes text, shapes, lines and pictures bounce in or draw themselves, with a few keyframes instead of a script. 1920 × 1080, 24 or 30 fps.

## Install
Go to **Releases**, download `BounceDraw_…_x64-setup.exe` and run it. Windows may say "Windows protected your PC" because the app isn't signed: click **More info → Run anyway**.

## In three steps
1. **Add** a text, a shape, a pen line or a picture (or drop the picture on the window). Text and shapes bounce right away, lines draw themselves, pictures stand still until you press **Apply bounce**.
2. **Drag the diamonds** on the timeline.
3. **Export**: transparent MOV (ProRes 4444), transparent PNGs, or a finished MP4.

## Bounce: three diamonds
1. Starts at the **start size** (usually 0 %).
2. Reaches the **end size** (usually 100 %). The bouncing begins here.
3. Stands still.

**Bounces** is how many, **Strength** is how high the first one goes (10 = it peaks at 110 %). Moving the third diamond changes the speed, never the number of bounces.
**Moves like**: *Ball* is a real bouncing ball, every bounce lower and shorter. *Spring* is evenly spaced and wobbles both ways. *Coin* gets closer and closer together, with a Speed up slider.
**Bounce out** plays the same move backwards. **Letter by letter** is for text.

## Wiggle
**+ Apply wiggle** makes any layer move at random around its own place, on top of everything else it does: it can bounce in and wiggle, or follow a line and shake.
- **Position**, **Rotation** and **Scale** each have a **Frequency** (new places per second) and an **Amplitude** (how far at most, 0 = off).
- The **link** button gives X and Y the same amounts. Linked scale grows and shrinks evenly; unlinked, it stretches.
- **Delay** is how long it stands still first. It is the first violet diamond in the timeline.
- **Fade in** and **Fade out** add their own diamonds. After the last one, the layer stands perfectly still.
- **Smooth** glides, **Jittery** jumps like stop motion. **Shuffle** gives another random wiggle with the same settings.
- **Perfect loop** brings it back to where it began at the end of the timeline.
The export is always exactly the wiggle you saw.

## Draw: two diamonds
1. The line starts drawing. 2. It is finished. **Erase** adds a second pair, and the line disappears from where it started.
Shapes and text draw their outline. With Bounce on as well, a layer draws itself first and bounces when the line is finished.

## Follow a line
A picture, text or shape can travel along a pen line or a shape: a plane on its route.
- **With the line**: it sits on the tip while the line draws itself.
- **Own timing**: two pink diamonds of its own, for example after the line is finished. Drag the layer, or the Start and End dots, to begin and stop anywhere on the line. Swap them to travel backwards.
- **Turn with the line** keeps the nose forward. **Nose points** says which way it looks in the original picture; the round handle fine-tunes it.
A hidden line still works as an invisible rail.

## Fade
Fade in and fade out have two green diamonds each, on any layer.

## Apply and remove
Every animation has its own **Apply** and **Remove** button. Or click one of its diamonds and press **Del**: the animation goes, the layer stays.

## Pen and points
Pen: click = corner, click and drag = curve, Shift = 45° steps, Enter = finish, click the first point = close.
Points: **grab the line anywhere and bend it**, drag points and handles (Alt breaks a smooth handle), double-click the line to add a point, double-click a point to switch between corner and curve, Del removes it. Shapes have **Turn into pen line**.

## Background
A colour, a picture or a video clip, to position things on. Transparent exports leave it out, the MP4 includes it, with the clip's sound. A clip sets the frame rate and the length. The clip itself is never changed.

## Timeline
Drag the bar between diamonds to move them together, Shift + drag the bar to move everything on the layer, **Shift + drag a diamond to squeeze or stretch all the layer's diamonds together** (the far end stays put), **Ctrl + drag to copy the animation to another layer**. The wheel zooms. **Drag a layer's name up or down** to change what is in front.

## Keys
Space play · ← → one frame (Shift = 10) · Home / End · V select, A points, P pen · L loop all / layer · H hide handles · F fit · Alt + arrows nudge · Del delete · Ctrl + D duplicate, Z / Y undo / redo, N / O / S / E · double-click a slider = reset.

Your work is remembered when you close the app. **Save project** makes a `.bdraw` file.

## How it's built
Electron (`src/`). `src/motion.js` is the maths, `src/renderer/render.js` draws both the preview and the export, `src/engine.js` runs the bundled ffmpeg. `npm test` checks both. GitHub Actions tests and builds the installer on every push to `main`.
