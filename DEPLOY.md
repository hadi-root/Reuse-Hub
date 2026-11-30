# ReUseHub: setup and hosting steps

## A. Run it on your own computer (testing)
1. Install Node.js 22.13 or newer from nodejs.org. Check: `node -v`
2. Unzip the project and open a terminal inside the `reusehub` folder.
3. Create the admin (once):
   `node server.js make-admin you@example.com "a-strong-password" "Your Name"`
4. Optional example listings: `node server.js seed`
5. Start: `node server.js`
6. Open http://localhost:3000 (buyers and sellers) and http://localhost:3000/admin/ (admin).

This only works while your computer and the terminal are on.

## B. Put it online (real hosting)
You need a host that (1) runs a Node.js server all the time and (2) keeps a disk for `data/reusehub.db`.
Vercel, Netlify and GitHub Pages cannot do this.

### Step 1: put the code on GitHub
1. Create a free account at github.com and a new private repository named `reusehub`.
2. Upload every file from the `reusehub` folder (not the folder itself). `data/` must NOT be uploaded (`.gitignore` already skips it).

### Step 2, option 1: Render (about $7 a month for the disk)
1. Sign up at render.com and connect GitHub.
2. New > Blueprint > choose your `reusehub` repository. Render reads `render.yaml`.
3. When asked, enter `ADMIN_EMAIL` and `ADMIN_PASSWORD` (8+ characters). This creates your admin account on first start.
4. Click Apply and wait for "Live". Open the `.onrender.com` link it shows.
Doing it by hand instead: New > Web Service > Runtime Node, Start Command `node server.js`, add environment variables
NODE_VERSION=22, DATA_DIR=/var/data, ADMIN_EMAIL, ADMIN_PASSWORD, then add a Disk mounted at `/var/data`.

### Step 2, option 2: Railway (about $5 a month, usage based)
1. Sign up at railway.com > New Project > Deploy from GitHub repo > pick `reusehub`.
2. Open the service > Variables: add DATA_DIR=/data, ADMIN_EMAIL, ADMIN_PASSWORD.
3. Add a Volume to the service and mount it at `/data`.
4. Settings > Networking > Generate Domain. Open that link.
(Railway runs `npm start`, which already runs `node server.js`.)

Menu names change from time to time. If a button has moved, look for the same idea: connect repo, set variables, attach disk, create domain.

### Step 3: check it is really hosted
- Close the terminal and shut your local server. Open the link on your phone using mobile data. If the site loads, it is hosted.
- Open `/admin/` on that link and log in with the admin email and password you set.
- In Admin, rename the three starter collection centres to real ones.
- Register a seller and a buyer, list an item, request it, accept it, complete it.

## Common problems
- Link only works when your PC is on: it is a tunnel (ngrok, VS Code Ports), not hosting.
- Everything disappears after a restart: no disk is attached, or `DATA_DIR` does not point to the disk's mount path.
- "Cannot find module node:sqlite" or syntax errors: the host is using Node older than 22.13. Set NODE_VERSION=22.
- Cannot log in as admin: ADMIN_PASSWORD was shorter than 8 characters, or an admin already existed (the variables only create the first admin). Add another with a shell: `node server.js make-admin EMAIL PASSWORD`.
- Login fails on the hosted site but works locally: make sure you opened the https link, not an old http one.

## Backups
Everything lives in one file: `reusehub.db` inside the disk. Download a copy regularly (Render and Railway both offer shell or volume backup options).
