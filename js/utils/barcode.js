// BoliFlow POS — Pure Vector SVG Barcode Generator (Code 128)
// Zero external dependencies, 100% offline-first, crisp vector rendering for labels & shelves

// Code 128 patterns (widths of alternating bars and spaces: b1, s1, b2, s2, b3, s3)
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', // 0-9
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', // 10-19
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', // 20-29
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', // 30-39
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', // 40-49
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', // 50-59
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', // 60-69
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', // 70-79
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', // 80-89
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', // 90-99
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112' // 100-106 (106 is STOP pattern with final bar)
];

const START_CODE_B = 104;
const STOP_CODE = 106;

/**
 * Encodes text into Code 128 (Code Set B) pattern string of '1's (bars) and '0's (spaces).
 * @param {string} text - Alphanumeric text to encode (ASCII 32 to 126)
 * @returns {{ pattern: string, checkDigit: number, modulesCount: number }}
 */
export function encodeCode128B(text) {
  const safeText = String(text || '').trim();
  const codes = [];

  // Start with Code Set B
  codes.push(START_CODE_B);
  let checksum = START_CODE_B;

  for (let i = 0; i < safeText.length; i++) {
    const charCode = safeText.charCodeAt(i);
    // ASCII 32 to 126 maps to Code 128B values 0 to 94
    const value = (charCode >= 32 && charCode <= 126) ? charCode - 32 : 0;
    codes.push(value);
    checksum += value * (i + 1);
  }

  const checkDigit = checksum % 103;
  codes.push(checkDigit);
  codes.push(STOP_CODE);

  // Convert pattern codes to 1s and 0s
  let bitString = '';
  codes.forEach(code => {
    const patternStr = CODE128_PATTERNS[code] || '111111';
    let isBar = true;
    for (let j = 0; j < patternStr.length; j++) {
      const width = parseInt(patternStr[j], 10);
      bitString += (isBar ? '1' : '0').repeat(width);
      isBar = !isBar;
    }
  });

  return {
    pattern: bitString,
    checkDigit,
    modulesCount: bitString.length,
    text: safeText
  };
}

/**
 * Generates a clean standalone SVG barcode element string.
 * @param {string} text - Text to encode (e.g. SKU or barcode number)
 * @param {Object} [options]
 * @param {number} [options.height=50] - Barcode bar height in px
 * @param {number} [options.moduleWidth=2] - Width of each module/bar in px
 * @param {number} [options.quietZone=10] - Quiet zone on sides in px
 * @param {boolean} [options.includeText=true] - Render text below barcode
 * @returns {string} SVG HTML markup
 */
export function generateCode128Svg(text, options = {}) {
  const height = options.height || 45;
  const moduleWidth = options.moduleWidth || 1.8;
  const quietZone = options.quietZone !== undefined ? options.quietZone : 10;
  const includeText = options.includeText !== false;
  const fontSize = options.fontSize || 11;

  const { pattern, text: safeText } = encodeCode128B(text);
  const barcodeWidth = pattern.length * moduleWidth;
  const totalWidth = barcodeWidth + (quietZone * 2);
  const totalHeight = includeText ? height + fontSize + 6 : height;

  let rects = '';
  let inBar = false;
  let barStart = 0;

  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] === '1') {
      if (!inBar) {
        inBar = true;
        barStart = i;
      }
    } else {
      if (inBar) {
        const barWidth = (i - barStart) * moduleWidth;
        const x = quietZone + (barStart * moduleWidth);
        rects += `<rect x="${x.toFixed(1)}" y="0" width="${barWidth.toFixed(1)}" height="${height}" fill="#000000"/>`;
        inBar = false;
      }
    }
  }

  // Final bar flush
  if (inBar) {
    const barWidth = (pattern.length - barStart) * moduleWidth;
    const x = quietZone + (barStart * moduleWidth);
    rects += `<rect x="${x.toFixed(1)}" y="0" width="${barWidth.toFixed(1)}" height="${height}" fill="#000000"/>`;
  }

  const textElement = includeText ? `
    <text
      x="${(totalWidth / 2).toFixed(1)}"
      y="${(height + fontSize + 2).toFixed(1)}"
      text-anchor="middle"
      font-family="monospace, monospace"
      font-size="${fontSize}"
      font-weight="bold"
      letter-spacing="2"
      fill="#1e293b"
    >${safeText}</text>
  ` : '';

  return `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 ${totalWidth.toFixed(1)} ${totalHeight.toFixed(1)}"
      width="100%"
      height="${totalHeight}"
      class="barcode-svg"
      shape-rendering="crispEdges"
    >
      ${rects}
      ${textElement}
    </svg>
  `.trim();
}
