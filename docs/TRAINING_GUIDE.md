# Training Guide (Training Booth)

The Training Booth (`http://localhost:5173/?mode=train`) lets you train lightweight face and hand classifiers on your own webcam in the browser.

## How many samples to collect

- Collect at least **80 samples per label** (the UI flags counts below 80).
- Always include a `neutral` class (or `none` for hands) so the classifier has a clear negative baseline and does not force every resting frame into an active trigger.

## Tips for reliable predictions

- **Vary your head angle**: tilt slightly left, right, and center while recording a 3-second burst.
- **Vary distance**: lean a little closer and sit back slightly.
- **Include both people**: if both of you will appear in the booth, record bursts from both of you under the same label.
- **Keep lighting steady**: dim rooms add landmark jitter; face a monitor or desk lamp.

## Reading the Confusion Matrix

After training finishes, the table shows **Actual row vs Predicted column**:

- Numbers on the green diagonal are correct validation predictions.
- Off-diagonal numbers show which two labels are being confused (for example, `smile` vs `big_smile`).

### Fixing weak classes

1. If `tongue_out` is confused with `surprised`, record 60 more `tongue_out` samples with your mouth less wide and 40 `surprised` samples with mouth open and eyebrows raised.
2. Delete noisy samples for a specific label using **Hapus Sampel Label**, re-record cleanly, and click **Latih Model Sekarang** again.
3. Use **Ekspor Dataset & Model** to save a JSON backup you can re-import anytime via **Impor JSON**.
