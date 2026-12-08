# The portrait: master prompt for the Gemini Flow agent

Brother Anselm's face is built from **23 matched images of one fictional friar**, plus a backdrop. The app moves between them: the mouth for speech, the eyes for blinking and looking around, the brows and mood for expression. For that to work, every image must be an exact edit of one base image.

## How to use it
1. Paste the whole prompt below into the Gemini Flow agent, with the aspect ratio set to **square (1:1)**.
2. If the agent can't make all of them in one run, do it in batches of about 8. **Always attach `base.png` as the reference image** and repeat the CHARACTER and FRAMING paragraphs each time.
3. Check each image against the base by flicking between them, for example in the Photos app. **The head, shoulders, light and background must not move at all.** Only the named feature may change. Redo any image where something else shifted.
4. Keep the file names exactly as listed. PNG or JPG are both fine.
5. Upload them to the repository in a folder `assets/original/` (GitHub → Add file → Upload files), or send them in the chat. I then cut them into layers, measure the face and tune the animation.

## The prompt

```
You are making a matched set of 23 square (1:1) images of ONE fictional character for a talking-head animation.
Every image after the first is an EDIT of image 1: same person, same pose, same camera, same framing, same lighting, same background, same clothes, pixel-for-pixel identical except for the one feature named. If anything else changes (head position, tilt, size, crop, light, background, clothing folds, beard shape), redo that image.

CHARACTER (keep identical in every image):
A fictional Catholic friar, about 50 years old, kind and intelligent face, warm brown eyes, short neat grey-brown hair with a slight receding hairline, clean-shaven or very short stubble (lips and mouth fully visible), no glasses, no jewellery except a small plain wooden cross on a cord. Brown Franciscan-style habit with the hood down, simple rope cord not visible. Not a likeness of any real person, pope or saint.

FRAMING AND LIGHT (keep identical):
Square 1:1. Head-and-shoulders portrait, facing the camera straight on, head level and centred. The face fills about the middle third of the image width. Eyes at about 35% of the image height from the top, mouth at about 55%. Shoulders reach the bottom edge. Soft warm key light from the upper left, gentle fill, photographic realism, sharp focus on the face, natural skin texture.
Background: a plain smooth dark-charcoal gradient, slightly lighter behind the head, no objects, no texture, no vignette pattern.
No text, no captions, no watermark, no frame, no hands in shot.

IMAGE 1 — base: mouth closed and relaxed, neutral kind expression, eyes open looking into the camera, brows relaxed.

Then make each edit FROM IMAGE 1, changing ONLY what is described (everything else identical to image 1):
MOUTH (eyes, brows, head unchanged):
2  mouth_eh — mouth slightly open as if saying "eh", teeth just visible
3  mouth_ah — mouth open wide as if saying "ah", jaw dropped, tongue low
4  mouth_fv — upper teeth resting on the lower lip, as if saying "f"
5  mouth_ee — lips spread wide as if saying "ee", teeth together and visible
6  mouth_oo — lips rounded and pushed forward as if saying "oo", small opening
7  mouth_rest_open — lips parted a few millimetres, relaxed, no teeth
8  mouth_mid — mouth half open, midway between closed and "ah"
9  mouth_o_soft — soft rounded "o" shape, medium opening
10 talk_smile — mouth open mid-word with a gentle smile at the corners
11 talk_stern — mouth open mid-word, corners level, serious and concerned
12 smile_wry — mouth closed in a gentle, warm smile
EYES (mouth, brows, head unchanged):
13 eyes_half — upper eyelids half closed
14 eyes_closed — eyes fully closed, relaxed
15 eyes_look_left — irises turned to the image's left, head still facing the camera
16 eyes_look_right — irises turned to the image's right, head still facing the camera
17 eyes_look_up — irises turned upward, head still facing the camera
18 eyes_look_down — irises turned downward, lids slightly lowered
BROWS (eyes, mouth, head unchanged):
19 brows_raised — both eyebrows raised, forehead lightly creased
20 brows_furrowed — brows drawn together and slightly down, thoughtful
21 brow_raise_left — only the eyebrow on the image's left raised
22 brow_raise_right — only the eyebrow on the image's right raised
MOOD:
23 stern — whole face concerned and serious: brows slightly together, mouth closed and level, eyes still on the camera

LAST, a separate image (not an edit, may differ completely):
24 backdrop — square 1:1, the softly lit interior of a quiet stone chapel or cloister in warm evening light, low detail, no people, no text; it will be shown blurred behind the friar.

Name each file exactly as given (e.g. mouth_eh.png). Output PNG at the highest resolution available, at least 1024×1024.
```

## Why these rules
- **Square, identical framing:** the app lays the mouth, eyes and brows over the base like transparent sheets, so even a 2-pixel shift shows as a jump.
- **Dark plain background:** the friar is cut out automatically and placed in front of the blurred backdrop.
- **Mouth fully visible, no glasses:** the lip-sync and the eye movement need a clear view.
- **Fictional face:** he must not resemble a real priest, pope or saint.
