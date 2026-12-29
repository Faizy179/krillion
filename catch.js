/* Small animated pixel sprites. Each uses the current answer's accent colour. */
const Catch = (() => {
  const fish = `
    <g class="tail"><path fill="#137caa" d="M21 9h2V7h2V5h2V3h2v14h-2v-2h-2v-2h-2v-2h-2z"/>
      <path fill="currentColor" d="M22 9h2V8h2V6h2v3h-1v2h1v3h-2v-2h-2v-1h-2z"/></g>
    <path fill="#1382ae" d="M3 9V7h2V5h5V3h2V1h4v2h2v2h3v2h2v6h-3v2h-5v2h-4v-2H5v-1H3v-2H1V9z"/>
    <path fill="currentColor" d="M2 9h2V7h2V6h4V5h7v1h3v2h2v4h-3v2h-6v1H9v-1H5v-2H2zM11 4V3h2V2h2v2zM12 15h2v2h-2z"/>
    <path fill="#12618c" opacity=".42" d="M4 12h8v-2h3V8h2v2h3V8h1v4h-2v2h-5v1H9v-1H5v-1H4z"/>
    <path fill="#bbfaff" d="M6 7h3V6h6v1H9v1H6zM17 7h2v1h-2zM3 11h2v1H3z"/>
    <path fill="#06345d" d="M6 9h2v2H6zM10 8h1v4h-1z"/><path fill="#ebffff" d="M6 9h1v1H6z"/>
    <path class="fin" fill="currentColor" d="M12 10h3v1h2v2h-3v-1h-2z"/>`;
  const sprout=`<path fill="currentColor" d="M14 6h2V2h2V1h1v2h-2v4h2v2h2v5h-2v2h-8v-2H9V9h2V7h2V3h-2V2h-1V1h3v2h1z"/>
    <path fill="#255691" d="M11 12h8v2h-2v1h-5v-1h-1z"/><path fill="#f6ffff" d="M12 8h5v4h-5z"/><path fill="#113c61" d="M14 9h2v2h-2z"/>
    <path class="fin" fill="currentColor" d="M7 7h2v3H7zM21 8h2V6h1v3h-2v2h-1zM12 16h2v2h-2zM17 16h2v2h-2z"/>`;
  const squid=`<path fill="currentColor" d="M12 1h6v1h2v2h2v4h2v3h-4v2H10v-2H6V8h2V4h2V2h2z"/>
    <path fill="#fff" opacity=".64" d="M10 4h2V3h4v1h-3v1h-2v2h-1z"/><path fill="#8f2356" d="M9 9h12v3H9z"/>
    <path fill="#fff" d="M10 8h3v3h-3zM17 8h3v3h-3z"/><path fill="#452154" d="M11 9h2v2h-2zM17 9h2v2h-2z"/>
    <path class="fin" fill="currentColor" d="M10 13h2v2h-1v2H8v-2h2zM14 13h2v5h-2zM18 13h2v2h2v2h-3v-2h-1z"/>`;
  const jewel=`<path fill="currentColor" d="M13 1h4v4h2v2h7v3h-3v2h-3v5h-3v-2h-4v2h-3v-5H7v-2H4V7h7V5h2z"/>
    <path fill="#fff9be" d="M14 3h2v3h-2zM6 8h6v1H6zM20 8h4v1h-4z"/><path fill="#c57517" d="M11 9h2v2h-2zM17 9h2v2h-2zM14 12h2v1h-2zM11 14h2v2h-2zM17 14h2v2h-2z"/>`;
  const pearl=`<path fill="currentColor" d="M12 2h6v2h4v2h2v6h-2v2h-3v2h-8v-2H8v-2H6V6h2V4h4z"/>
    <path fill="#fff1cd" d="M13 3h4v1h-4zM10 5h3v1h-1v2H9V6h1z"/>
    <path fill="#ae6326" d="M8 11h3v2H9v-1H8zM13 14h5v1h-5zM20 11h3v1h-2v1h-1zM13 8h1v3h-1zM17 8h1v3h-1z"/><path fill="#fff" d="M22 1h1v2h2v1h-2v2h-1V4h-2V3h2zM6 13h1v1h1v1H7v1H6v-1H5v-1h1z"/>`;
  const timeout=`<path fill="currentColor" d="M9 2h12v3h-2v3h-2v3h2v3h2v3H9v-3h2v-3h2V8h-2V5H9z"/><path fill="#263755" d="M12 5h6v2h-2v5h2v2h-6v-2h2V7h-2z"/>`;
  const icons=[sprout,fish,pearl,squid,jewel];
  const notes=['Small catch. A little deeper.','Solid – swims with the school.','A bright find in open water.','Few divers reach this one.','A once-in-a-lifetime catch.'];
  function sprite(rank){
    return `<svg class="catch-art" viewBox="0 0 30 19" aria-hidden="true">${icons[rank]||timeout}</svg>`;
  }
  return {sprite,notes};
})();
