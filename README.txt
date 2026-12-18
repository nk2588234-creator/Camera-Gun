AR CAMERA FPS SIMULATOR

1. Extract the ZIP and open the folder in VS Code.
2. Open index.html with the Live Server extension (phone par HTTPS host chahiye, file:// par camera nahi chalega).
3. Allow camera. INTERNET ON rakhein - person-detection model (TensorFlow.js COCO-SSD) pehli baar online load hota hai.
4. FIRE dabayein. Agar crosshair ke upar camera mein koi insaan aa jaye to crosshair red ho jata hai,
   aur goli lagne par screen ke chaaron corners/sides mein red effect + "TARGET HIT" + vibration aata hai.

REAL SOUND / REAL GUN IMAGE (optional)
- assets/gunshot.mp3  (ya .wav/.ogg): apni real gunshot recording yahan rakhein, app apne aap use karega.
  Na ho to app ki improved synthesized sound (crack + blast + thump + echo + shell tink) chalti hai.
- assets/gun.png: real pistol ki transparent-background PNG (first-person view) rakhein, to drawn pistol ki jagah wahi dikhegi.
  Sirf royalty-free / licensed files use karein (Pixabay, Freesound CC0 etc.).

Yeh sirf screen par visual game effect hai - detection sirf "person box" dhundta hai, koi real asar nahi.
