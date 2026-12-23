// A printed page names its address. Filters and calculators change it without a new page.
export default function printAddress(): void {
  addEventListener('beforeprint', () => {
    const place = document.querySelector('[data-print-address]');
    if (place) place.textContent = location.href;
  });
}
