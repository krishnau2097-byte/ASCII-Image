# ASCII Observatory

Turn any supported photo into a portrait made of moving type. Upload a picture, watch the characters settle into place, and move your pointer across the canvas to send a ripple through the image.

[Run locally](#run-locally) · [Deploy to Vercel](#deploy-to-vercel) · [How it works](#how-it-works)

![ASCII Observatory on desktop with a silver ASCII portrait and editing controls](docs/images/desktop.png)

## What you can do

| Feature | What you’ll see |
| --- | --- |
| Upload or drag and drop | Turn a JPEG, PNG, or WebP image up to 20 MB into ASCII. |
| Animate a portrait | Watch the falling-character reveal, face-centered zoom, blinking eyes, hair motion, and pointer ripples. |
| Style it | Pick Moonlight, Sunflower, Lily, or Photo Color. Tune detail and contrast by hand or use Groq Auto Style. |
| Save the result | Download the current canvas as a PNG or copy the character grid as plain text. |

<details>
<summary>See the mobile studio in the Sunflower palette</summary>

<img src="docs/images/mobile.png" alt="Mobile ASCII Observatory screenshot with a warm amber portrait and stacked controls" width="390">

</details>

## Run locally

Use **Node.js 22**. From the repository root:

```sh
npm run dev
```

Open [localhost:4173](http://127.0.0.1:4173). Try **Load sample** or choose a photo. The basic editor runs without an API key.

To enable local Auto Style, copy `.env.example` to `.env.local`, set `GROQ_API_KEY` to your own key, and restart the dev server:

```sh
node --env-file=.env.local dev.mjs
```

## Deploy to Vercel

1. Import the GitHub repository and keep **Root Directory** set to the repository root.
2. In **Settings → Environment Variables**, add `GROQ_API_KEY` as a sensitive server-side variable for **Production** and **Preview**. Paste the key directly into Vercel and keep `.env.local` out of Git.
3. Deploy. If you saved the variable after deployment, redeploy to pick it up.
4. On the deployed URL, upload a photo, then choose **Groq Auto Style**. A successful request shows **“Groq style applied.”**

| Environment variable | Required | Default |
| --- | --- | --- |
| `GROQ_API_KEY` | For Auto Style | Set your own key in Vercel |
| `GROQ_MODEL` | Optional | `qwen/qwen3.8-27b` |
| `GROQ_FALLBACK_MODEL` | Optional | `openai/gpt-oss-20b` |

The included `vercel.json` serves `public/` and configures the Node function at `/api/analyze`. [Vercel environment variables](https://vercel.com/docs/environment-variables)

## How it works

1. **Canvas 2D** samples the photo’s pixels. Each cell gets a character and brightness based on the source image.
2. **MediaPipe** locates facial landmarks and segments hair in the browser. Face-specific effects depend on detection. Other images can still use the reveal and ripple effects.
3. **Groq Auto Style** runs when you select it. The app sends a compressed image preview and uses the returned palette, detail, and contrast. If the vision model is unavailable, the fallback request uses only measurements such as brightness and tonal spread. The basic conversion stays in the browser.

```sh
npm test
npm run build
```

The test suite checks the API’s style validation and fallback. The build runs JavaScript syntax checks.

## Credits

Sample photo by NASA, distributed in the [scikit-image sample collection](https://scikit-image.org/docs/stable/api/skimage.data.html#skimage.data.astronaut). The studio’s original renderer takes visual inspiration from [Living ASCII Portrait](https://github.com/mishratanya2311/Living-ASCII-Portrait).
