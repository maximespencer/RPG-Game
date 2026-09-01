import { Injectable } from '@angular/core';
import { RESOLUTION } from '@common/constants/consts';
import html2canvas from 'html2canvas';

@Injectable({
  providedIn: 'root',
})
export class CaptureService {

  /**
   * Captures an html element and encodes the image url
   */
  async captureElement(element: HTMLElement): Promise<string> {
    element.style.border = 'none';
    const canvas = await this.renderElement(element);
    return canvas.toDataURL('image/jpeg', RESOLUTION);
  }

  /**
   * Captures an html element in image form
   */
  private async renderElement(element: HTMLElement) {
    return html2canvas(element, { useCORS: true, backgroundColor: null, scale: 0.5 });
  }
}
