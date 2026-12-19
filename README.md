# Spider Bomb Arena

Play in a modern desktop or mobile browser: after GitHub Pages is enabled, open the Pages URL shown in the repository's **Settings → Pages** or in the deployment workflow.

## Play

- Enter a nickname and choose a bot count, then select **Main Solo vs Bot**.
- On desktop, move with **WASD** or the arrow keys. On phones and tablets, use the on-screen joystick.
- When a spider bomb attaches, press **Space** on desktop or tap **MASH** on mobile 12 times before its fuse runs out.
- Bom mengevaluasi ulang pemain bebas terdekat 20 kali per detik di seluruh arena dan membagi target agar dua bom tidak mengejar orang yang sama; setiap berhasil dilepas, fuse berkurang 0,5 detik dan kecepatan bom naik 0,5 unit hingga maksimum 2 unit di atas kecepatan karakter.
- Survive until the last player. The arena shrinks every five eliminations; sudden death begins after five minutes.
- Arena awal berukuran 120 × 120 dengan rintangan tembok tambahan; bom laba-laba berukuran mendekati tinggi karakter.

The solo mode runs locally in the browser against bots. Invitation codes now connect devices to the same online lobby through PeerJS. The current game simulation remains solo versus bots; real-time player movement still needs the next multiplayer gameplay layer.

Room invitation can start when the host has at least 3 connected players.

## GitHub Pages

This repository is configured to publish from GitHub Actions. Push to `main`, then wait for **Actions → Deploy Spider Bomb Arena** to finish. The public game address will be `https://<github-username>.github.io/<repository-name>/`.

All game scripts and the Three.js library are included here, so the page does not need an external asset host.
