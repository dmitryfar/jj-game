import QRCode from 'qrcode';

export class QRCodeDisplay {
  private container: HTMLDivElement;
  private qrCanvas: HTMLCanvasElement;
  private urlText: HTMLParagraphElement;
  private instructionText: HTMLParagraphElement;

  constructor(controllerUrl: string) {
    // Create container
    this.container = document.createElement('div');
    this.container.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: white;
      padding: 20px;
      border-radius: 12px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      z-index: 1000;
      max-width: 280px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    `;

    // Title
    const title = document.createElement('h3');
    title.textContent = '📱 Connect Controller';
    title.style.cssText = `
      margin: 0 0 10px 0;
      font-size: 18px;
      color: #333;
      font-weight: 600;
    `;

    // QR Code canvas
    this.qrCanvas = document.createElement('canvas');
    this.qrCanvas.style.cssText = `
      width: 200px;
      height: 200px;
      border: 2px solid #eee;
      border-radius: 8px;
      display: block;
      margin: 0 auto 12px auto;
    `;

    // Instruction text
    this.instructionText = document.createElement('p');
    this.instructionText.textContent = 'Scan with your phone:';
    this.instructionText.style.cssText = `
      margin: 0 0 8px 0;
      font-size: 14px;
      color: #666;
      text-align: center;
    `;

    // URL text
    this.urlText = document.createElement('p');
    this.urlText.style.cssText = `
      margin: 0;
      font-size: 11px;
      color: #999;
      word-break: break-all;
      text-align: center;
      line-height: 1.4;
    `;

    // Assemble
    this.container.appendChild(title);
    this.container.appendChild(this.instructionText);
    this.container.appendChild(this.qrCanvas);
    this.container.appendChild(this.urlText);
    // Attach to document so the QR panel is visible
    document.body.appendChild(this.container);

    // Generate QR code
    this.updateQRCode(controllerUrl);
  }

  async updateQRCode(url: string): Promise<void> {
    try {
      await QRCode.toCanvas(this.qrCanvas, url, {
        width: 200,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#FFFFFF',
        },
      });
      this.urlText.textContent = url;
    } catch (err) {
      console.error('[QR] Failed to generate QR code:', err);
      this.urlText.textContent = 'Error generating QR code';
    }
  }

  show(): void {
    this.container.style.display = 'block';
  }

  hide(): void {
    this.container.style.display = 'none';
  }

  destroy(): void {
    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
  }
}
