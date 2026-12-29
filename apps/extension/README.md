# lesfric Reach extension

Fills job application forms from what you prepared in lesfric. It never submits anything.

## Install

1. Open `chrome://extensions`, turn on **Developer mode**.
2. **Load unpacked**, and pick this folder.
3. Reload any lesfric tab that was already open.

It works with lesfric at `http://localhost:5173` and the deployed Cloud Run address listed in
`manifest.json`. If you open lesfric at another address, add it there under `bridge.js`.

## Use

1. On a job in Reach, press **Open application**.
2. On the form, press **Fill** in the panel at the bottom right.
3. Read every field. Solid outlines were filled; dashed ones still need you.
4. Submit the form yourself, then press **I submitted it** to record it.

The panel shows on Greenhouse, Lever, Ashby, Workday and Amazon Jobs. Elsewhere your resume is
downloaded so you can attach it by hand. On Workday, sign in first and press Fill on each page.

## What it does not do

It does not click submit, next or apply, tick boxes, type passwords, solve CAPTCHAs, or answer
questions about pay, notice, visa, permission to work or personal identity unless you saved an
answer to that question. It only fills empty fields.

## What it keeps

The details for one application (name, email, phone, links, answers and the resume PDF), in the
browser's memory for two hours. It holds no lesfric login and sends nothing anywhere.
