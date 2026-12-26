/* ---------- Driveflare 9Router-Style Connect Hub + Official SVG Brand Logos ---------- */
const DF_OFFICIAL_LOGOS = {
  mistral: {
    bg: '#1c1917', fg: '#ffffff',
    svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M3.428 3.4h3.429v3.428H3.428V3.4zm13.714 0h3.43v3.428h-3.43V3.4z" fill="gold"/><path d="M3.428 6.828h6.857v3.429H3.429V6.828zm10.286 0h6.857v3.429h-6.857V6.828z" fill="#FFAF00"/><path d="M3.428 10.258h17.144v3.428H3.428v-3.428z" fill="#FF8205"/><path d="M3.428 13.686h3.429v3.428H3.428v-3.428zm6.858 0h3.429v3.428h-3.429v-3.428zm6.856 0h3.43v3.428h-3.43v-3.428z" fill="#FA500F"/><path d="M0 17.114h10.286v3.429H0v-3.429zm13.714 0H24v3.429H13.714v-3.429z" fill="#E10500"/></svg>',
  },
  openai: {
    bg: '#ffffff', fg: '#111111',
    svg: '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"/></svg>',
  },
  codex: {
    bg: '#0d0d0d', fg: '#ffffff',
    svg: '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"/></svg>',
  },
  anthropic: {
    bg: '#ffffff', fg: '#d97757',
    svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z" fill="#D97757" fill-rule="nonzero"/></svg>',
  },
  deepseek: {
    bg: '#ffffff', fg: '#4d6bfe',
    svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 01-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 00-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 01-.465.137 9.597 9.597 0 00-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 001.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 011.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 01.415-.287.302.302 0 01.2.288.306.306 0 01-.31.307.303.303 0 01-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 01-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 01.016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 01-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z" fill="#4D6BFE"/></svg>',
  },
  fireworks: {
    bg: '#ffffff', fg: '#5019c5',
    svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path clip-rule="evenodd" d="M14.8 5l-2.801 6.795L9.195 5H7.397l3.072 7.428a1.64 1.64 0 003.038.002L16.598 5H14.8zm1.196 10.352l5.124-5.244-.699-1.669-5.596 5.739a1.664 1.664 0 00-.343 1.807 1.642 1.642 0 001.516 1.012L16 17l8-.02-.699-1.669-7.303.041h-.002zM2.88 10.104l.699-1.669 5.596 5.739c.468.479.603 1.189.343 1.807a1.643 1.643 0 01-1.516 1.012l-8-.018-.002.002.699-1.669 7.303.042-5.122-5.246z" fill="#5019C5" fill-rule="evenodd"/></svg>',
  },
  gemini: {
    bg: '#ffffff', fg: '#3186ff',
    svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" fill="#3186FF"/><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" fill="url(#df_gem_0)"/><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" fill="url(#df_gem_1)"/><path d="M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z" fill="url(#df_gem_2)"/><defs><linearGradient gradientUnits="userSpaceOnUse" id="df_gem_0" x1="7" x2="11" y1="15.5" y2="12"><stop stop-color="#08B962"/><stop offset="1" stop-color="#08B962" stop-opacity="0"/></linearGradient><linearGradient gradientUnits="userSpaceOnUse" id="df_gem_1" x1="8" x2="11.5" y1="5.5" y2="11"><stop stop-color="#F94543"/><stop offset="1" stop-color="#F94543" stop-opacity="0"/></linearGradient><linearGradient gradientUnits="userSpaceOnUse" id="df_gem_2" x1="3.5" x2="17.5" y1="13.5" y2="12"><stop stop-color="#FABC12"/><stop offset=".46" stop-color="#FABC12" stop-opacity="0"/></linearGradient></defs></svg>',
  },
  openrouter: {
    bg: '#1e1b4b', fg: '#ffffff',
    svg: '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M18.654 3.87a5.087 5.087 0 110 10.174L23.7 19.09c.64.641.187 1.737-.72 1.737H8.48a8.479 8.479 0 010-16.958h10.175zM8.479 7.26a5.087 5.087 0 100 10.176 5.087 5.087 0 000-10.175z"/></svg>',
  },
  groq: {
    bg: '#f55036', fg: '#ffffff',
    svg: '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12.036 2c-3.853-.035-7 3-7.036 6.781-.035 3.782 3.055 6.872 6.908 6.907h2.42v-2.566h-2.292c-2.407.028-4.38-1.866-4.408-4.23-.029-2.362 1.901-4.298 4.308-4.326h.1c2.407 0 4.358 1.915 4.365 4.278v6.305c0 2.342-1.944 4.25-4.323 4.279a4.375 4.375 0 01-3.033-1.252l-1.851 1.818A7 7 0 0012.029 22h.092c3.803-.056 6.858-3.083 6.879-6.816v-6.5C18.907 4.963 15.817 2 12.036 2z"/></svg>',
  },
  qwen: {
    bg: '#ffffff', fg: '#082dff',
    svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M19.713 2.825h-5.907c0-.251-.066-.503-.196-.728L12.819.728A1.46 1.46 0 0 0 11.559 0h-1.58c-.52 0-1 .275-1.26.728l-2.42 4.19a1.45 1.45 0 0 0 0 1.453l.791 1.37c.26.448.74.727 1.26.727h11.36c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451l-.79-1.37a1.46 1.46 0 0 0-1.26-.728zM.195 9.905l2.951 5.115a1.46 1.46 0 0 0-.531.531l-.791 1.37a1.45 1.45 0 0 0 0 1.452l.79 1.37c.26.448.74.727 1.26.727h4.84c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451L5.086 7.083a1.46 1.46 0 0 0-1.26-.728h-1.58c-.52 0-1 .276-1.26.728l-.79 1.37a1.45 1.45 0 0 0 0 1.452m15.888 13.367 2.951-5.115c.217.125.469.196.728.196h1.582c.52 0 1-.275 1.26-.728l.79-1.37a1.45 1.45 0 0 0 0-1.451l-2.42-4.191a1.46 1.46 0 0 0-1.259-.728h-1.582c-.52 0-1 .276-1.259.728l-5.678 9.838a1.45 1.45 0 0 0 0 1.452l.79 1.37c.26.448.74.727 1.26.727h1.582c.52 0 1-.275 1.26-.728z" fill="#082dff"/></svg>',
  },
  zai: {
    bg: '#111827', fg: '#ffffff',
    svg: '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12.105 2L9.927 4.953H.653L2.83 2h9.276zM23.254 19.048L21.078 22h-9.242l2.174-2.952h9.244zM24 2L9.264 22H0L14.736 2H24z"/></svg>',
  },
  kimi: {
    bg: '#ffffff', fg: '#111111',
    svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M21.846 0a1.923 1.923 0 110 3.846H20.15a.226.226 0 01-.227-.226V1.923C19.923.861 20.784 0 21.846 0z" fill="#1783FF"/><path d="M11.065 11.199l7.257-7.2c.137-.136.06-.41-.116-.41H14.3a.164.164 0 00-.117.051l-7.82 7.756c-.122.12-.302.013-.302-.179V3.82c0-.127-.083-.23-.185-.23H3.186c-.103 0-.186.103-.186.23V19.77c0 .128.083.23.186.23h2.69c.103 0 .186-.102.186-.23v-3.25c0-.069.025-.135.069-.178l2.424-2.406a.158.158 0 01.205-.023l6.484 4.772a7.677 7.677 0 003.453 1.283c.108.012.2-.095.2-.23v-3.06c0-.117-.07-.212-.164-.227a5.028 5.028 0 01-2.027-.807l-5.613-4.064c-.117-.078-.132-.279-.028-.381z" fill="currentColor"/></svg>',
  },
  kiro: {
    bg: '#6d28d9', fg: '#ffffff',
    svg: '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4.594 6.677C6.67-2.226 18.746-2.211 21.16 6.632c.353 1.297 1.725 7.582-1.673 13.747-1.545 2.797-5.841 5.49-6.99 1.883C8.6 25.477 3.315 24.1 5.789 18.609l-.318.143c-3.57 1.305-3.863-1.208-3.173-2.513.45-.84.727-1.335.937-1.897.353-.975.458-1.568.593-2.498.27-1.837.277-3.607.765-5.167zm8.37.01a.92.92 0 00-.81.428c-.217.323-.33.825-.33 1.462 0 .705.15 1.89 1.14 1.89h.008c.757 0 1.214-.705 1.214-1.89 0-.622-.127-1.125-.367-1.455a1.014 1.014 0 00-.855-.435zm4.08 0a.92.92 0 00-.81.428c-.217.323-.33.825-.33 1.462 0 .705.15 1.89 1.14 1.89h.008c.757 0 1.215-.705 1.215-1.89 0-.622-.128-1.125-.368-1.455a1.014 1.014 0 00-.855-.435z"/></svg>',
  },
  together: {
    bg: '#ffffff', fg: '#fc4c02',
    svg: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M23.197 4.503A6 6 0 0015 2.307a5.973 5.973 0 00-2.995 4.933l5.996.008v.515h-5.996c.039.937.298 1.87.8 2.74a6 6 0 1010.39-6z" fill="#EF2CC1"/><path d="M.805 4.5A6 6 0 003 12.697a5.972 5.972 0 005.77.127L5.779 7.627l.446-.257 2.997 5.192A6 6 0 10.804 4.5z" fill="#CAAEF5"/><path d="M12 23.894a6 6 0 005.999-6c0-2.13-1.1-3.996-2.775-5.06l-3.005 5.189-.444-.258 2.997-5.192A6 6 0 1012 23.894z" fill="#FC4C02"/></svg>',
  },
  ollama: {
    bg: '#ffffff', fg: '#111111',
    svg: '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M7.905 1.09c.216.085.411.225.588.41.295.306.544.744.734 1.263.191.522.315 1.1.362 1.68a5.054 5.054 0 012.049-.636l.051-.004c.87-.07 1.73.087 2.48.474.101.053.2.11.297.17.05-.569.172-1.134.36-1.644.19-.52.439-.957.733-1.264a1.67 1.67 0 01.589-.41c.257-.1.53-.118.796-.042.401.114.745.368 1.016.737.248.337.434.769.561 1.287.23.934.27 2.163.115 3.645l.053.04.026.019c.757.576 1.284 1.397 1.563 2.35.435 1.487.216 3.155-.534 4.088l-.018.021.002.003c.417.762.67 1.567.724 2.4l.002.03c.064 1.065-.2 2.137-.814 3.19l-.007.01.01.024c.472 1.157.62 2.322.438 3.486l-.006.039a.651.651 0 01-.747.536.648.648 0 01-.54-.742c.167-1.033.01-2.069-.48-3.123a.643.643 0 01.04-.617l.004-.006c.604-.924.854-1.83.8-2.72-.046-.779-.325-1.544-.8-2.273a.644.644 0 01.18-.886l.009-.006c.243-.159.467-.565.58-1.12a4.229 4.229 0 00-.095-1.974c-.205-.7-.58-1.284-1.105-1.683-.595-.454-1.383-.673-2.38-.61a.653.653 0 01-.632-.371c-.314-.665-.772-1.141-1.343-1.436a3.288 3.288 0 00-1.772-.332c-1.245.099-2.343.801-2.67 1.686a.652.652 0 01-.61.425c-1.067.002-1.893.252-2.497.703-.522.39-.878.935-1.066 1.588a4.07 4.07 0 00-.068 1.886c.112.558.331 1.02.582 1.269l.008.007c.212.207.257.53.109.785-.36.622-.629 1.549-.673 2.44-.05 1.018.186 1.902.719 2.536l.016.019a.643.643 0 01.095.69c-.576 1.236-.753 2.252-.562 3.052a.652.652 0 01-1.269.298c-.243-1.018-.078-2.184.473-3.498l.014-.035-.008-.012a4.339 4.339 0 01-.598-1.309l-.005-.019a5.764 5.764 0 01-.177-1.785c.044-.91.278-1.842.622-2.59l.012-.026-.002-.002c-.293-.418-.51-.953-.63-1.545l-.005-.024a5.352 5.352 0 01.093-2.49c.262-.915.777-1.701 1.536-2.269.06-.045.123-.09.186-.132-.159-1.493-.119-2.73.112-3.67.127-.518.314-.95.562-1.287.27-.368.614-.622 1.015-.737.266-.076.54-.059.797.042zm4.116 9.09c.936 0 1.8.313 2.446.855.63.527 1.005 1.235 1.005 1.94 0 .888-.406 1.58-1.133 2.022-.62.375-1.451.557-2.403.557-1.009 0-1.871-.259-2.493-.734-.617-.47-.963-1.13-.963-1.845 0-.707.398-1.417 1.056-1.946.668-.537 1.55-.849 2.485-.849zm0 .896a3.07 3.07 0 00-1.916.65c-.461.37-.722.835-.722 1.25 0 .428.21.829.61 1.134.455.347 1.124.548 1.943.548.799 0 1.473-.147 1.932-.426.463-.28.7-.686.7-1.257 0-.423-.246-.89-.683-1.256-.484-.405-1.14-.643-1.864-.643zm.662 1.21l.004.004c.12.151.095.37-.056.49l-.292.23v.446a.375.375 0 01-.376.373.375.375 0 01-.376-.373v-.46l-.271-.218a.347.347 0 01-.052-.49.353.353 0 01.494-.051l.215.172.22-.174a.353.353 0 01.49.051zm-5.04-1.919c.478 0 .867.39.867.871a.87.87 0 01-.868.871.87.87 0 01-.867-.87.87.87 0 01.867-.872zm8.706 0c.48 0 .868.39.868.871a.87.87 0 01-.868.871.87.87 0 01-.867-.87.87.87 0 01.867-.872z"/></svg>',
  },
  lmstudio: {
    bg: '#18181b', fg: '#ffffff',
    svg: '<svg fill="currentColor" fill-rule="evenodd" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2.84 2a1.273 1.273 0 100 2.547h14.107a1.273 1.273 0 100-2.547H2.84zM7.935 5.33a1.273 1.273 0 000 2.548H22.04a1.274 1.274 0 000-2.547H7.935zM3.624 9.935c0-.704.57-1.274 1.274-1.274h14.106a1.274 1.274 0 010 2.547H4.898c-.703 0-1.274-.57-1.274-1.273zM1.273 12.188a1.273 1.273 0 100 2.547H15.38a1.274 1.274 0 000-2.547H1.273zM3.624 16.792c0-.704.57-1.274 1.274-1.274h14.106a1.273 1.273 0 110 2.547H4.898c-.703 0-1.274-.57-1.274-1.273zM13.029 18.849a1.273 1.273 0 100 2.547h9.698a1.273 1.273 0 100-2.547h-9.698z" fill-opacity=".3"/><path d="M2.84 2a1.273 1.273 0 100 2.547h10.287a1.274 1.274 0 000-2.547H2.84zM7.935 5.33a1.273 1.273 0 000 2.548H18.22a1.274 1.274 0 000-2.547H7.935zM3.624 9.935c0-.704.57-1.274 1.274-1.274h10.286a1.273 1.273 0 010 2.547H4.898c-.703 0-1.274-.57-1.274-1.273zM1.273 12.188a1.273 1.273 0 100 2.547H11.56a1.274 1.274 0 000-2.547H1.273zM3.624 16.792c0-.704.57-1.274 1.274-1.274h10.286a1.273 1.273 0 110 2.547H4.898c-.703 0-1.274-.57-1.274-1.273zM13.029 18.849a1.273 1.273 0 100 2.547h5.78a1.273 1.273 0 100-2.547h-5.78z"/></svg>',
  },
};

const dfHub = {
  filter: 'all',
  query: '',
  activeGroupId: '',   // '' = hub list, else group key
  editingPid: '',      // provider id currently expanded for inline edit
  pickerOpen: false,
  pickerModels: [],
  pickerFilter: '',
  testResults: {},     // providerId -> { ok, ms, status, error }
  toolTestResults: {}, // groupId::modelId -> { ok, ms, error }
  testingPids: new Set(),
  testingToolKey: '',
  testingCat: '',
  sheet: null,         // null | { type: 'groupTech' } | { type: 'model', mid }
};

function dfHubLogoFor(key, apiType, name) {
  const k = String(key || '').toLowerCase();
  if (k === 'chatgpt-codex' || k === 'chatgpt-oauth') return DF_OFFICIAL_LOGOS.codex;
  if (k.includes('mistral')) return DF_OFFICIAL_LOGOS.mistral;
  if (k.includes('fireworks')) return DF_OFFICIAL_LOGOS.fireworks;
  if (k.includes('deepseek')) return DF_OFFICIAL_LOGOS.deepseek;
  if (k.includes('anthropic') || k.includes('claude')) return DF_OFFICIAL_LOGOS.anthropic;
  if (k.includes('openai')) return DF_OFFICIAL_LOGOS.openai;
  if (k.includes('gemini') || k.includes('google')) return DF_OFFICIAL_LOGOS.gemini;
  if (k.includes('openrouter')) return DF_OFFICIAL_LOGOS.openrouter;
  if (k.includes('groq')) return DF_OFFICIAL_LOGOS.groq;
  if (k.includes('qwen') || k.includes('dashscope')) return DF_OFFICIAL_LOGOS.qwen;
  if (k.includes('zai') || k.includes('z.ai') || k.includes('glm')) return DF_OFFICIAL_LOGOS.zai;
  if (k.includes('kimi') || k.includes('moonshot')) return DF_OFFICIAL_LOGOS.kimi;
  if (k.includes('kiro')) return DF_OFFICIAL_LOGOS.kiro;
  if (k.includes('together')) return DF_OFFICIAL_LOGOS.together;
  if (k.includes('ollama')) return DF_OFFICIAL_LOGOS.ollama;
  if (k.includes('lmstudio') || k.includes('lm-studio')) return DF_OFFICIAL_LOGOS.lmstudio;
  if (apiType === 'anthropic-messages') return DF_OFFICIAL_LOGOS.anthropic;
  if (apiType === 'openai-compatible' || apiType === 'openai-responses') return DF_OFFICIAL_LOGOS.openai;
  return { bg: 'var(--m-primary-container)', fg: 'var(--m-on-primary-container)', svg: esc(dfInitials(name, key)) };
}

function dfHubCleanAcctLabel(provName, groupName, provId) {
  const raw = String(provName || provId || '').trim();
  const pipe = raw.indexOf('|');
  if (pipe > 0) {
    const left = raw.slice(0, pipe).trim().toLowerCase();
    const gLow = String(groupName || '').trim().toLowerCase();
    if (!gLow || left === gLow || gLow.includes(left) || left.includes(gLow)) {
      const right = raw.slice(pipe + 1).trim();
      if (right) return right;
    }
  }
  return raw;
}

function dfHubBuildGroups() {
  const presets = dfBulkPresetMap();
  const provs = (state.config && state.config.providers) || [];
  const ov = state.overview || {};
  const groups = [];

  // Map normalized preset baseUrl -> preset key
  const urlToPreset = new Map();
  for (const [pk, pv] of Object.entries(presets)) {
    const u = dfNormalizeBaseUrl(pv.baseUrl);
    if (u && !urlToPreset.has(u)) urlToPreset.set(u, pk);
  }

  // Group configured non-OAuth providers by preset key or custom (baseUrl + api)
  const byPreset = new Map();
  const customMap = new Map();
  for (const p of provs) {
    if (String(p.auth || '').toLowerCase() === 'chatgpt-oauth' || p.api === 'kiro') continue;
    const norm = dfNormalizeBaseUrl(p.baseUrl);
    const pk = urlToPreset.get(norm) || (presets[p.id] ? p.id : '');
    if (pk && presets[pk]) {
      if (!byPreset.has(pk)) byPreset.set(pk, []);
      byPreset.get(pk).push(p);
    } else {
      const ck = 'custom::' + String(p.api || 'openai-compatible') + '::' + (norm || p.id);
      if (!customMap.has(ck)) customMap.set(ck, []);
      customMap.get(ck).push(p);
    }
  }

  // 1. Custom Providers
  for (const [ck, list] of customMap.entries()) {
    const first = list[0];
    const cleanTitle = String(first.name || first.id).split('|')[0].trim();
    const title = cleanTitle.includes('@') ? (providerHost(first.baseUrl) || first.id) : (cleanTitle || providerHost(first.baseUrl) || first.id);
    groups.push({
      id: ck,
      cat: 'custom',
      presetKey: 'custom',
      name: title,
      baseUrl: first.baseUrl || '',
      api: first.api || 'openai-compatible',
      auth: first.auth || (first.api === 'anthropic-messages' ? 'apiKey' : 'bearer'),
      logo: dfHubLogoFor(title + ' ' + first.baseUrl, first.api, title),
      providers: list,
      connectedCount: list.length,
      enabled: list.some((p) => p.enabled),
      defaultModels: [],
    });
  }

  // 2. Built-in API Key Providers (connected pinned first, priority order)
  const priority = ['mistral', 'fireworks', 'openai', 'openai-responses', 'anthropic', 'deepseek', 'openrouter', 'groq', 'gemini', 'qwen', 'zai', 'kimi', 'together', 'ollama', 'lmstudio'];
  const presetKeys = Object.keys(presets).sort((a, b) => {
    const ca = (byPreset.get(a) || []).length > 0 ? 1 : 0;
    const cb = (byPreset.get(b) || []).length > 0 ? 1 : 0;
    if (ca !== cb) return cb - ca;
    const ia = priority.indexOf(a);
    const ib = priority.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return String(presets[a].name || a).localeCompare(String(presets[b].name || b));
  });
  for (const pk of presetKeys) {
    const pv = presets[pk];
    const list = byPreset.get(pk) || [];
    groups.push({
      id: 'preset::' + pk,
      cat: 'apikey',
      presetKey: pk,
      name: pv.name || pk,
      baseUrl: pv.baseUrl || '',
      api: pv.api || 'openai-compatible',
      auth: pv.auth || 'bearer',
      logo: dfHubLogoFor(pk + ' ' + pv.name, pv.api, pv.name),
      providers: list,
      connectedCount: list.length,
      enabled: list.some((p) => p.enabled),
      defaultModels: pv.defaultModels || [],
    });
  }

  // 3. OAuth Providers (ChatGPT Codex & Kiro)
  const chatgptAccts = ov.chatgptAccounts || [];
  const chatgptProvs = provs.filter((p) => String(p.auth || '').toLowerCase() === 'chatgpt-oauth');
  groups.push({
    id: 'oauth::chatgpt',
    cat: 'oauth',
    presetKey: 'chatgpt-codex',
    name: 'ChatGPT Codex',
    baseUrl: 'chatgpt.com/backend-api/codex',
    api: 'openai-responses',
    auth: 'chatgpt-oauth',
    logo: DF_OFFICIAL_LOGOS.codex,
    providers: chatgptProvs,
    connectedCount: chatgptAccts.length,
    enabled: chatgptProvs.length ? chatgptProvs.some((p) => p.enabled) : chatgptAccts.length > 0,
    defaultModels: [],
  });

  const kiroSigned = Boolean(state.kiroStatus && state.kiroStatus.signedIn);
  const kiroProvs = provs.filter((p) => p.api === 'kiro');
  groups.push({
    id: 'oauth::kiro',
    cat: 'oauth',
    presetKey: 'kiro',
    name: 'Kiro Subscription',
    baseUrl: 'kiro.dev',
    api: 'kiro',
    auth: 'none',
    logo: DF_OFFICIAL_LOGOS.kiro,
    providers: kiroProvs,
    connectedCount: kiroSigned ? 1 : 0,
    enabled: kiroProvs.length ? kiroProvs.some((p) => p.enabled) : kiroSigned,
    defaultModels: [],
  });

  return groups;
}

function dfHubSyncLegacyCards() {
  const panel = $('#panel-connect');
  if (!panel) return;
  // Tag native ChatGPT and Kiro cards once so we can reveal them cleanly inside OAuth Detail
  const cgptEl = $('#chatgpt-accounts');
  if (cgptEl && typeof cgptEl.closest === 'function') {
    cgptEl.closest('.card')?.classList?.toggle?.('df-legacy-chatgpt', true);
  }
  const kiroEl = $('#kiro-signin-badge');
  if (kiroEl && typeof kiroEl.closest === 'function') {
    kiroEl.closest('.card')?.classList?.toggle?.('df-legacy-kiro', true);
  }
  panel.classList?.toggle?.('df-show-oauth-chatgpt', dfHub.activeGroupId === 'oauth::chatgpt');
  panel.classList?.toggle?.('df-show-oauth-kiro', dfHub.activeGroupId === 'oauth::kiro');
}

function dfHubCardHtml(g) {
  const errs = g.providers.filter((p) => dfHub.testResults[p.id] && !dfHub.testResults[p.id].ok).length;
  const hasAny = g.connectedCount > 0;
  const tagTxt = g.cat === 'custom' ? (g.api === 'anthropic-messages' ? 'Anthropic' : 'Chat') : '';
  return '<div class="df-pcard" data-hub-open="' + esc(g.id) + '">' +
    '<div class="df-pcard-left">' +
      '<div class="df-pico" style="background:' + g.logo.bg + ';color:' + g.logo.fg + ';">' + g.logo.svg + '</div>' +
      '<div class="df-pinfo">' +
        '<div class="df-pname">' + esc(g.name) + '</div>' +
        '<div class="df-pmeta">' +
          (hasAny
            ? '<span class="df-stat ok"><span class="df-sdot"></span>' + esc(t('hub.connected_cnt', { count: g.connectedCount })) + '</span>' +
              (errs ? '<span class="df-stat err"><span class="df-sdot"></span>' + esc(t('hub.error_cnt', { count: errs })) + '</span>' : '') +
              (tagTxt ? '<span class="df-stat tag">' + esc(tagTxt) + '</span>' : '')
            : '<span class="df-pnone">' + esc(t('hub.none_connected')) + '</span>') +
        '</div>' +
      '</div>' +
    '</div>' +
    (hasAny && g.cat !== 'oauth'
      ? '<button type="button" class="df-m3sw' + (g.enabled ? ' on' : '') + '" data-hub-gsw="' + esc(g.id) + '" aria-pressed="' + (g.enabled ? 'true' : 'false') + '" aria-label="' + esc(g.name) + '"></button>'
      : '<span class="df-chev">›</span>') +
  '</div>';
}

function dfHubUniqueGroupModels(g) {
  const map = new Map();
  for (const p of g.providers) {
    for (const m of (p.models || [])) {
      if (!map.has(m.id)) map.set(m.id, m);
    }
  }
  return [...map.values()];
}

function dfHubBuildModel(dm, p, aliasSet, hideFlag) {
  const mid = dm.id;
  const isGeminiModel = String(p.baseUrl || '').toLowerCase().includes('generativelanguage.googleapis.com') && String(mid || '').toLowerCase().includes('gemini');
  const isReasoningApi = p.api === 'anthropic-messages' || p.api === 'openai-responses' || p.api === 'kiro' || isGeminiModel;
  const modelReasoning = dm.reasoning !== undefined ? dm.reasoning !== false : isReasoningApi;
  const efforts = (dm.reasoningEfforts && dm.reasoningEfforts.length)
    ? dm.reasoningEfforts
    : ((dm.thinking && Array.isArray(dm.thinking.efforts) && dm.thinking.efforts.length) ? dm.thinking.efforts : ['low', 'medium', 'high']);
  const out = {
    id: mid,
    alias: typeof uniqueAlias === 'function' ? uniqueAlias(dm.alias || mid, p.id || '', aliasSet) : mid,
    name: dm.name || mid,
    enabled: true,
    inputs: (dm.inputs && dm.inputs.length) ? dm.inputs.slice() : ['text'],
    reasoning: modelReasoning,
    thinking: dm.thinking ? JSON.parse(JSON.stringify(dm.thinking)) : {
      mode: modelReasoning ? 'anthropic-adaptive' : 'off',
      efforts: efforts.slice(),
      defaultLevel: dm.defaultEffort || 'high',
    },
    contextWindow: dm.contextWindow || (isGeminiModel ? 1000000 : 128000),
    maxTokens: dm.maxTokens || 32768,
    defaultMaxOut: dm.defaultMaxOut || 16384,
    supportsTools: dm.supportsTools !== false,
    ...(dm.pricing ? { pricing: { ...dm.pricing } } : {}),
  };
  if (hideFlag) out.hidden = true;
  return out;
}

function dfHubToggleGroupModel(g, modelObj) {
  const mid = modelObj.id;
  const existsInAny = g.providers.some((p) => (p.models || []).some((m) => m.id === mid));
  g.providers.forEach((p, idx) => {
    p.models = p.models || [];
    if (existsInAny) {
      p.models = p.models.filter((m) => m.id !== mid);
    } else if (!p.models.some((m) => m.id === mid)) {
      const aliasSet = new Set(p.models.map((x) => x.alias));
      p.models.push(dfHubBuildModel(modelObj, p, aliasSet, idx > 0));
    }
  });
  markDirty(true);
  renderProviders();
  rerenderRoutingFormPreservingDrafts();
  renderDfConnectHub();
}

function dfHubPickerChipsHtml(g) {
  const selectedIds = new Set(dfHubUniqueGroupModels(g).map((m) => m.id));
  const pq = String(dfHub.pickerFilter || '').trim().toLowerCase();
  const pickerList = (dfHub.pickerModels || [])
    .filter((m) => !pq || String(m.id || '').toLowerCase().includes(pq))
    .slice()
    .sort((a, b) => (selectedIds.has(a.id) ? 0 : 1) - (selectedIds.has(b.id) ? 0 : 1));
  if (!pickerList.length) {
    return '<div class="mut" style="padding:4px 2px;">' + esc(t('bulk.picker_empty')) + '</div>';
  }
  return pickerList.map((m) => {
    const on = selectedIds.has(m.id);
    const ctx = dfBulkFmtCtx(m.contextWindow);
    return '<button type="button" class="df-bulk-mchip' + (on ? ' selected' : '') + '" data-hub-pickm="' + esc(m.id) + '">' +
      '<span>' + (on ? '✓ ' : '+ ') + esc(m.id) + '</span>' + (ctx ? '<span class="mctx">' + esc(ctx) + '</span>' : '') +
    '</button>';
  }).join('');
}

async function dfHubTestProvider(p, groupModelId) {
  const mid = (p.models || []).find((m) => m.enabled)?.id
    || (p.models || [])[0]?.id
    || groupModelId
    || '';
  const basePayload = {
    providerId: p.id,
    baseUrl: p.baseUrl,
    api: p.api,
    auth: p.auth,
    apiKey: p.apiKey || '',
    accountId: p.accountId || '',
    customHeaders: p.customHeaders || {},
  };
  const t0 = Date.now();
  dfHub.testingPids.add(p.id);
  try {
    if (mid) {
      const res = await api('/api/test', 'POST', { ...basePayload, modelId: mid });
      const ms = Number(res.latencyMs || (Date.now() - t0));
      if (p.id) {
        state.modelTest[p.id + '::' + (res.modelId || mid)] = {
          ok: !!res.ok,
          ms,
          err: res.error || '',
        };
      }
      dfHub.testResults[p.id] = { ok: !!res.ok, ms, error: res.error || '' };
      return !!res.ok;
    }
    // No models configured yet: verify API key authentication & reachability via /api/models
    const res = await api('/api/models', 'POST', basePayload);
    const ms = Math.max(1, Date.now() - t0);
    const ok = !!res.ok && Array.isArray(res.models);
    dfHub.testResults[p.id] = {
      ok,
      ms,
      error: ok ? '' : (res.error || t('provider.discovery_failed')),
    };
    return ok;
  } catch (err) {
    dfHub.testResults[p.id] = { ok: false, ms: 0, error: err.message || 'error' };
    return false;
  } finally {
    dfHub.testingPids.delete(p.id);
  }
}

async function dfHubRunTestAll(cat) {
  const groups = dfHubBuildGroups().filter((g) => g.cat === cat && g.providers.length > 0);
  const jobs = [];
  for (const g of groups) {
    const gMid = dfHubUniqueGroupModels(g)[0]?.id || '';
    for (const p of g.providers) {
      if (p.enabled) jobs.push({ p, gMid });
    }
  }
  if (!jobs.length) {
    toast(t('hub.test_all_none'), 'err');
    return;
  }
  dfHub.testingCat = cat;
  renderDfConnectHub();
  let ok = 0, errs = 0, cursor = 0;
  const worker = async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const pass = await dfHubTestProvider(job.p, job.gMid);
      if (pass) ok++; else errs++;
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, () => worker()));
  dfHub.testingCat = '';
  renderDfConnectHub();
  toast(t('hub.test_all_done', { count: ok, errs }), errs ? 'err' : 'ok');
}

async function dfHubFetchGroupModels(g) {
  const donor = g.providers.find((p) => p.enabled) || g.providers[0];
  if (!donor) {
    dfOpenBulkModalForHub({ presetKey: g.presetKey, name: g.name, baseUrl: g.baseUrl, api: g.api, auth: g.auth, sourceModels: g.defaultModels, lockEndpoint: g.cat !== 'custom', isCustomCreate: false });
    return;
  }
  const btn = $('#df-hub-fetch-models');
  if (btn) { btn.disabled = true; btn.textContent = t('common.fetching'); }
  try {
    const res = await api('/api/models', 'POST', {
      providerId: donor.id,
      baseUrl: donor.baseUrl,
      api: donor.api,
      auth: donor.auth,
      apiKey: donor.apiKey || '',
      accountId: donor.accountId || '',
      customHeaders: donor.customHeaders || {},
    });
    if (!res.ok) throw new Error(res.error || t('provider.discovery_failed'));
    const list = res.models || [];
    if (!list.length) { toast(t('provider.no_models_returned'), 'err'); return; }
    dfHub.pickerModels = list;
    dfHub.pickerOpen = true;
    dfHub.pickerFilter = '';
    renderDfConnectHub();
    toast(t('provider.discovered_count', { count: list.length }), 'ok');
  } catch (err) {
    toast(t('provider.fetch_failed', { error: err.message }), 'err');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = t('hub.fetch_pick_btn'); }
  }
}

function renderDfConnectHub(isBackgroundPoll) {
  if (typeof document === 'undefined') return;
  const listView = $('#df-hub-list-view');
  const detailView = $('#df-hub-detail-view');
  if (!listView || !detailView) return;

  // Avoid disrupting typing inside inline account edit or model filter during background polls
  if (isBackgroundPoll && dfHub.activeGroupId && detailView.contains?.(document.activeElement)) {
    return;
  }

  const groups = dfHubBuildGroups();
  if (dfHub.activeGroupId && !groups.some((g) => g.id === dfHub.activeGroupId)) {
    dfHub.activeGroupId = '';
    dfHub.sheet = null;
    dfHubCloseSheet();
  }
  dfHubSyncLegacyCards();

  if (!dfHub.activeGroupId) {
    listView.classList?.toggle?.('hidden', false);
    detailView.classList?.toggle?.('hidden', true);

    const f = dfHub.filter || 'all';
    const q = String(dfHub.query || '').trim().toLowerCase();
    const clearBtn = $('#df-hub-search-clear');
    if (clearBtn) clearBtn.classList?.toggle?.('hidden', !q);

    const match = (g) => {
      if (f === 'connected' && g.connectedCount === 0) return false;
      if (f !== 'all' && f !== 'connected' && g.cat !== f) return false;
      if (q) {
        const hay = [g.name, g.presetKey, g.baseUrl, ...g.providers.map((p) => p.name)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    };

    let html = '';

    // 1. Custom Providers — RIGHT AT THE TOP!
    if (f === 'all' || f === 'connected' || f === 'custom') {
      const list = groups.filter((g) => g.cat === 'custom' && match(g));
      html += '<div class="df-hub-sec">' +
        '<div class="df-hub-sec-title">' + esc(t('hub.sec_custom')) + '</div>' +
        '<button type="button" class="df-hub-pill-btn primary" id="df-hub-add-anth">' + esc(t('hub.add_anthropic')) + '</button>' +
        '<button type="button" class="df-hub-pill-btn" id="df-hub-add-oai">' + esc(t('hub.add_openai')) + '</button>' +
        '<button type="button" class="df-hub-pill-btn" id="df-hub-scan-local">' + esc(t('hub.scan_local')) + '</button>' +
        (list.length ? list.map(dfHubCardHtml).join('') : '<div class="df-hub-empty">' + esc(t('hub.no_custom')) + '</div>') +
      '</div>';
    }

    // 2. API Key Providers
    if (f === 'all' || f === 'connected' || f === 'apikey') {
      const list = groups.filter((g) => g.cat === 'apikey' && match(g));
      if (list.length || f === 'apikey' || q) {
        html += '<div class="df-hub-sec">' +
          '<div class="df-hub-sec-title">' + esc(t('hub.sec_apikey')) + '</div>' +
          '<button type="button" class="df-hub-pill-btn" data-hub-testall="apikey"' + (dfHub.testingCat === 'apikey' ? ' disabled' : '') + '>' +
            esc(dfHub.testingCat === 'apikey' ? t('hub.testing_all') : t('hub.test_all')) +
          '</button>' +
          (list.length ? list.map(dfHubCardHtml).join('') : '<div class="df-hub-empty">' + esc(t('hub.no_match')) + '</div>') +
        '</div>';
      }
    }

    // 3. OAuth Providers
    if (f === 'all' || f === 'connected' || f === 'oauth') {
      const list = groups.filter((g) => g.cat === 'oauth' && match(g));
      if (list.length || f === 'oauth') {
        html += '<div class="df-hub-sec">' +
          '<div class="df-hub-sec-title">' + esc(t('hub.sec_oauth')) + '</div>' +
          '<button type="button" class="df-hub-pill-btn" data-hub-testall="oauth"' + (dfHub.testingCat === 'oauth' ? ' disabled' : '') + '>' +
            esc(dfHub.testingCat === 'oauth' ? t('hub.testing_all') : t('hub.test_all')) +
          '</button>' +
          (list.length ? list.map(dfHubCardHtml).join('') : '<div class="df-hub-empty">' + esc(t('hub.no_match')) + '</div>') +
        '</div>';
      }
    }

    const secHost = $('#df-hub-sections');
    if (secHost) secHost.innerHTML = html;
    return;
  }

  // DETAIL VIEW
  listView.classList?.toggle?.('hidden', true);
  detailView.classList?.toggle?.('hidden', false);
  const g = groups.find((x) => x.id === dfHub.activeGroupId);
  if (!g) return;

  if (g.cat === 'oauth') {
    detailView.innerHTML =
      '<div class="df-det-bar">' +
        '<button type="button" class="btn btn-sm" id="df-hub-back">' + esc(t('hub.back_all')) + '</button>' +
      '</div>' +
      '<div class="df-det-card">' +
        '<div style="display:flex;align-items:center;gap:13px;">' +
          '<div class="df-pico" style="background:' + g.logo.bg + ';color:' + g.logo.fg + ';width:48px;height:48px;">' + g.logo.svg + '</div>' +
          '<div style="min-width:0;flex:1;">' +
            '<div class="df-pname" style="font-size:17px;">' + esc(g.name) + '</div>' +
            '<div class="mut">' + esc(t('hub.oauth_manage_hint')) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    return;
  }

  const groupModels = dfHubUniqueGroupModels(g);

  const acctsHtml = g.providers.length
    ? g.providers.map((p, idx) => {
        const cleanLabel = dfHubCleanAcctLabel(p.name, g.name, p.id);
        const isHidden = (p.models || []).length > 0 && (p.models || []).every((m) => m.hidden);
        const tr = dfHub.testResults[p.id];
        const testing = dfHub.testingPids.has(p.id);
        const editing = dfHub.editingPid === p.id;
        return '<div class="df-acct-row">' +
          '<div class="df-acct-top">' +
            '<div style="min-width:0;flex:1;">' +
              '<div class="df-acct-name">' + esc(cleanLabel) + '</div>' +
              '<div class="df-pmeta">' +
                (tr
                  ? (tr.ok
                      ? '<span class="df-stat ok"><span class="df-sdot"></span>' + (tr.ms ? tr.ms + 'ms' : 'OK') + '</span>'
                      : '<span class="df-stat err"><span class="df-sdot"></span>' + esc(dfShortLabel(tr.error || 'Error', 24)) + '</span>')
                  : '<span class="df-stat ok"><span class="df-sdot"></span>' + esc(p.enabled ? t('status.live') : t('hub.status_off')) + '</span>') +
                '<button type="button" class="df-stat tag" data-hub-ahide="' + esc(p.id) + '" style="cursor:pointer;">' +
                  esc(isHidden ? t('hub.hidden_badge') : (idx === 0 ? t('hub.primary_badge') : t('hub.visible_badge'))) +
                '</button>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="df-m3sw' + (p.enabled ? ' on' : '') + '" data-hub-asw="' + esc(p.id) + '" aria-pressed="' + (p.enabled ? 'true' : 'false') + '"></button>' +
          '</div>' +
          '<div class="df-acct-actions">' +
            '<button type="button" class="ghost-btn sm" data-hub-atest="' + esc(p.id) + '"' + (testing ? ' disabled' : '') + '>' + esc(testing ? t('hub.testing_one') : t('common.test')) + '</button>' +
            '<button type="button" class="ghost-btn sm" data-hub-aedit="' + esc(p.id) + '">' + esc(editing ? t('hub.edit_done') : t('hub.edit_btn')) + '</button>' +
            '<button type="button" class="ghost-btn sm danger" data-hub-adel="' + esc(p.id) + '">' + esc(t('common.delete')) + '</button>' +
          '</div>' +
          (editing ? (
            '<div class="df-acct-edit">' +
              '<div class="field" style="margin:0;"><label>' + esc(t('provider.display_name')) + '</label>' +
                '<input type="text" data-hub-ename="' + esc(p.id) + '" value="' + esc(p.name || '') + '" /></div>' +
              '<div class="field" style="margin:0;"><label>' + esc(t('provider.api_key_label')) + '</label>' +
                '<input type="password" data-hub-ekey="' + esc(p.id) + '" value="' + esc(p.apiKey || '') + '" autocomplete="off" /></div>' +
            '</div>'
          ) : '') +
        '</div>';
      }).join('')
    : '<div style="text-align:center;padding:14px 6px;">' +
        '<div class="mut" style="margin-bottom:10px;">' + esc(t('hub.empty_accounts', { name: g.name })) + '</div>' +
        '<button type="button" class="btn btn-primary btn-sm" id="df-hub-empty-add">' + esc(t('hub.empty_add_cta')) + '</button>' +
      '</div>';

  detailView.innerHTML =
    '<div class="df-det-bar">' +
      '<button type="button" class="btn btn-sm" id="df-hub-back">' + esc(t('hub.back_all')) + '</button>' +
      '<button type="button" class="btn btn-primary btn-sm" id="df-hub-add-key">' + esc(t('hub.add_key_btn')) + '</button>' +
    '</div>' +
    '<div class="df-det-card">' +
      '<div style="display:flex;align-items:center;gap:13px;">' +
        '<div class="df-pico" style="background:' + g.logo.bg + ';color:' + g.logo.fg + ';width:50px;height:50px;">' + g.logo.svg + '</div>' +
        '<div style="min-width:0;flex:1;">' +
          '<div class="df-pname" style="font-size:17px;">' + esc(g.name) + '</div>' +
          '<div class="mut mono" style="font-size:12px;overflow-wrap:anywhere;">' + esc(String(g.baseUrl || '').replace(/^https?:\/\//, '')) + '</div>' +
          '<div class="df-pmeta">' +
            '<span class="df-stat ' + (g.connectedCount ? 'ok' : 'tag') + '"><span class="df-sdot"></span>' + esc(t('hub.connected_cnt', { count: g.connectedCount })) + '</span>' +
            '<span class="df-stat tag">' + esc(t('hub.group_models_title', { count: groupModels.length })) + '</span>' +
          '</div>' +
        '</div>' +
        (g.providers.length ? '<button type="button" class="btn btn-sm" id="df-hub-open-tech" style="flex-shrink:0;">⚙ ' + esc(t('hub.tech_btn')) + '</button>' : '') +
      '</div>' +
    '</div>' +
    '<div class="df-det-card">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
        '<div>' +
          '<div style="font-weight:700;font-size:14.5px;">' + esc(t('hub.group_models_title', { count: groupModels.length })) + '</div>' +
          '<div class="mut" style="font-size:12px;">' + esc(t('hub.group_models_sub', { name: g.name })) + '</div>' +
        '</div>' +
        '<button type="button" class="btn btn-sm" id="df-hub-fetch-models">' + esc(t('hub.fetch_pick_btn')) + '</button>' +
      '</div>' +
      '<div class="df-det-models-wrap">' +
        (groupModels.length
          ? groupModels.map((m) => {
              const ctx = dfBulkFmtCtx(m.contextWindow);
              const tRes = dfHub.toolTestResults[g.id + '::' + m.id];
              return '<div class="df-gmodel-chip" role="button" tabindex="0" data-hub-open-model="' + esc(m.id) + '">' +
                '<span>' + esc(m.id) + '</span>' +
                (ctx ? '<span class="mctx">' + esc(ctx) + '</span>' : '') +
                (tRes && tRes.ok ? '<span style="color:var(--by-success);">✓</span>' : '') +
                '<button type="button" class="mrm" data-hub-rm-model="' + esc(m.id) + '" aria-label="' + esc(t('model.remove_aria', { id: m.id })) + '">×</button>' +
              '</div>';
            }).join('')
          : '<div class="mut">' + esc(t('hub.group_models_empty')) + '</div>') +
      '</div>' +
      (groupModels.length ? '<div class="mut" style="font-size:11.5px;">' + esc(t('hub.model_chip_hint')) + '</div>' : '') +
      (dfHub.pickerOpen && dfHub.pickerModels.length ? (
        '<div class="df-bulk-picker">' +
          '<div class="df-bulk-picker-bar">' +
            '<input type="search" id="df-hub-mfilter" value="' + esc(dfHub.pickerFilter) + '" placeholder="' + esc(t('bulk.picker_search_ph')) + '" autocomplete="off" />' +
          '</div>' +
          '<div class="df-bulk-picker-list" id="df-hub-picker-list">' +
            dfHubPickerChipsHtml(g) +
          '</div>' +
        '</div>'
      ) : '') +
    '</div>' +
    '<div class="df-det-card">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '<div style="font-weight:700;font-size:14.5px;">' + esc(t('hub.accounts_title', { count: g.providers.length })) + '</div>' +
        (g.providers.length >= 2 ? '<span class="df-stat tag">' + esc(t('hub.pool_ready')) + '</span>' : '') +
      '</div>' +
      '<div>' + acctsHtml + '</div>' +
    '</div>';
}

function dfHubCloseSheet() {
  dfHub.sheet = null;
  const scrim = $('#df-hub-sheet-scrim');
  const box = $('#df-hub-sheet');
  if (scrim) scrim.hidden = true;
  if (box) box.hidden = true;
}

function dfHubHdrRowHtml(k, v) {
  return '<div class="df-hdr-row">' +
    '<input type="text" data-hdr-k placeholder="' + esc(t('provider.header_name')) + '" value="' + esc(k || '') + '" autocomplete="off" />' +
    '<input type="text" data-hdr-v placeholder="' + esc(t('provider.header_value')) + '" value="' + esc(v || '') + '" autocomplete="off" />' +
    '<button type="button" class="ghost-btn sm danger" data-hdr-rm aria-label="' + esc(t('common.remove')) + '">×</button>' +
  '</div>';
}

function renderDfHubSheet() {
  const scrim = $('#df-hub-sheet-scrim');
  const box = $('#df-hub-sheet');
  if (!scrim || !box) return;
  if (!dfHub.sheet) {
    scrim.hidden = true;
    box.hidden = true;
    return;
  }
  const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
  if (!g || !g.providers.length) {
    dfHubCloseSheet();
    return;
  }

  scrim.hidden = false;
  box.hidden = false;
  const donor = g.providers.find((p) => p.enabled) || g.providers[0];
  const cnt = g.providers.length;

  if (dfHub.sheet.type === 'groupTech') {
    const hdrs = Object.entries(donor.customHeaders || {});
    box.innerHTML =
      '<div class="df-hub-sheet-handle"></div>' +
      '<div class="df-hub-sheet-head">' +
        '<div>' +
          '<div style="font-weight:700;font-size:15.5px;">⚙ ' + esc(t('hub.tech_title', { name: g.name })) + '</div>' +
          '<div class="mut" style="font-size:12px;">' + esc(t('hub.tech_sub', { count: cnt })) + '</div>' +
        '</div>' +
        '<button type="button" class="ghost-btn sm" id="df-hub-sheet-close" aria-label="' + esc(t('common.close')) + '">×</button>' +
      '</div>' +
      '<div class="df-hub-sheet-body">' +
        '<div class="field" style="margin:0;"><label>' + esc(t('provider.base_url')) + '</label>' +
          '<input type="text" id="df-tech-url" value="' + esc(donor.baseUrl || '') + '" autocomplete="off" /></div>' +
        '<div class="grid-2">' +
          '<div class="field" style="margin:0;"><label>' + esc(t('provider.api_dialect')) + '</label>' +
            '<select id="df-tech-api">' +
              '<option value="openai-compatible"' + (donor.api === 'openai-compatible' ? ' selected' : '') + '>openai-compatible (/v1/chat/completions)</option>' +
              '<option value="openai-responses"' + (donor.api === 'openai-responses' ? ' selected' : '') + '>openai-responses (/v1/responses)</option>' +
              '<option value="anthropic-messages"' + (donor.api === 'anthropic-messages' ? ' selected' : '') + '>anthropic-messages (/v1/messages)</option>' +
            '</select></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('provider.auth_mode')) + '</label>' +
            '<select id="df-tech-auth">' +
              '<option value="bearer"' + (donor.auth === 'bearer' ? ' selected' : '') + '>' + esc(t('provider.auth_bearer')) + '</option>' +
              '<option value="apiKey"' + (donor.auth === 'apiKey' ? ' selected' : '') + '>' + esc(t('provider.auth_apikey')) + '</option>' +
              '<option value="none"' + (donor.auth === 'none' ? ' selected' : '') + '>' + esc(t('provider.auth_none')) + '</option>' +
            '</select></div>' +
        '</div>' +
        '<div class="field" style="margin:0;"><label>' + esc(t('provider.account_id_label', { token: '{accountId}' })) + '</label>' +
          '<input type="text" id="df-tech-acctid" value="' + esc(donor.accountId || '') + '" placeholder="' + esc(t('provider.account_id_placeholder')) + '" autocomplete="off" /></div>' +
        '<div class="field" style="margin:0;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
            '<label style="margin:0;">' + esc(t('provider.custom_headers')) + '</label>' +
            '<button type="button" class="ghost-btn sm" id="df-tech-add-hdr">+ ' + esc(t('provider.add_header')) + '</button>' +
          '</div>' +
          '<div id="df-tech-headers" style="display:flex;flex-direction:column;gap:6px;">' +
            (hdrs.length ? hdrs.map(([k, v]) => dfHubHdrRowHtml(k, v)).join('') : '') +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="df-hub-sheet-foot">' +
        '<button type="button" class="btn btn-primary" id="df-tech-apply">' + esc(t('hub.apply_group_btn', { count: cnt })) + '</button>' +
        '<button type="button" class="btn" id="df-hub-sheet-cancel">' + esc(t('common.cancel')) + '</button>' +
      '</div>';
    return;
  }

  if (dfHub.sheet.type === 'model') {
    const mid = dfHub.sheet.mid;
    const m = dfHubUniqueGroupModels(g).find((x) => x.id === mid);
    if (!m) {
      dfHubCloseSheet();
      return;
    }
    const mode = m.thinking?.mode || (m.reasoning ? 'anthropic-adaptive' : 'off');
    const tKey = g.id + '::' + mid;
    const tRes = dfHub.toolTestResults[tKey];
    const testingTool = dfHub.testingToolKey === tKey;
    const inputs = m.inputs || ['text'];
    const roles = m.roles || [];

    box.innerHTML =
      '<div class="df-hub-sheet-handle"></div>' +
      '<div class="df-hub-sheet-head">' +
        '<div style="min-width:0;flex:1;">' +
          '<div class="mono" style="font-weight:700;font-size:14.5px;overflow-wrap:anywhere;">' + esc(m.id) + '</div>' +
          '<div class="mut" style="font-size:12px;">' + esc(t('hub.model_sheet_sub', { count: cnt })) + '</div>' +
        '</div>' +
        '<button type="button" class="ghost-btn sm" id="df-hub-sheet-close" aria-label="' + esc(t('common.close')) + '">×</button>' +
      '</div>' +
      '<div class="df-hub-sheet-body">' +
        '<div class="df-sheet-bar">' +
          '<button type="button" class="btn btn-sm" id="df-mparam-test-tools"' + (testingTool ? ' disabled' : '') + '>' + esc(testingTool ? t('hub.testing_one') : t('common.test_tools')) + '</button>' +
          '<span id="df-mparam-tool-stat">' +
            (tRes
              ? (tRes.ok
                  ? '<span class="df-stat ok"><span class="df-sdot"></span>OK ' + (tRes.ms ? tRes.ms + 'ms' : '') + '</span>'
                  : '<span class="df-stat err"><span class="df-sdot"></span>' + esc(dfShortLabel(tRes.error || 'Error', 28)) + '</span>')
              : '') +
          '</span>' +
          '<button type="button" class="ghost-btn sm danger" id="df-mparam-delete" style="margin-left:auto;">' + esc(t('common.delete')) + '</button>' +
        '</div>' +
        '<div class="df-cap-wrap">' +
          '<label class="df-cap-pill"><input type="checkbox" id="df-mp-in-text"' + (inputs.includes('text') ? ' checked' : '') + ' />' + esc(t('model.cap_text')) + '</label>' +
          '<label class="df-cap-pill"><input type="checkbox" id="df-mp-in-img"' + (inputs.includes('image') ? ' checked' : '') + ' />' + esc(t('model.cap_image')) + '</label>' +
          '<label class="df-cap-pill"><input type="checkbox" id="df-mp-in-vid"' + (inputs.includes('video') ? ' checked' : '') + ' />' + esc(t('model.cap_video')) + '</label>' +
          '<label class="df-cap-pill"><input type="checkbox" id="df-mp-tools"' + (m.supportsTools !== false ? ' checked' : '') + ' />' + esc(t('model.cap_tools')) + '</label>' +
          '<label class="df-cap-pill"><input type="checkbox" id="df-mp-reason"' + (m.reasoning ? ' checked' : '') + ' />' + esc(t('model.badge_reasoning')) + '</label>' +
          '<label class="df-cap-pill"><input type="checkbox" id="df-mp-pres-reason"' + (m.preserveReasoning ? ' checked' : '') + ' />' + esc(t('model.cap_preserve_reasoning')) + '</label>' +
          '<label class="df-cap-pill"><input type="checkbox" id="df-mp-role-orch"' + (!roles.length || roles.includes('orchestrator') ? ' checked' : '') + ' />' + esc(t('model.cap_orchestrator')) + '</label>' +
          '<label class="df-cap-pill"><input type="checkbox" id="df-mp-role-exec"' + (!roles.length || roles.includes('executor') ? ' checked' : '') + ' />' + esc(t('model.cap_executor')) + '</label>' +
        '</div>' +
        '<div class="grid-2">' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.display_name')) + '</label><input type="text" id="df-mp-name" value="' + esc(m.name || m.id) + '" /></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.context_window')) + '</label><input type="number" id="df-mp-ctx" value="' + (Number(m.contextWindow) || 200000) + '" /></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.max_output')) + '</label><input type="number" id="df-mp-max" value="' + (Number(m.maxTokens) || 32768) + '" /></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.thinking_mode')) + '</label>' +
            '<select id="df-mp-think">' +
              '<option value="off"' + (mode === 'off' ? ' selected' : '') + '>off</option>' +
              '<option value="anthropic-adaptive"' + (mode === 'anthropic-adaptive' ? ' selected' : '') + '>anthropic-adaptive</option>' +
              '<option value="enabled"' + (mode === 'enabled' ? ' selected' : '') + '>' + esc(t('model.thinking_enabled')) + '</option>' +
            '</select></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.default_effort')) + '</label><input type="text" id="df-mp-effort" value="' + esc(m.thinking?.defaultLevel || 'high') + '" /></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.budget_tokens')) + '</label><input type="number" id="df-mp-budget" value="' + (Number(m.thinking?.budgetTokens) || 0) + '" /></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.compaction_effort')) + '</label>' +
            '<select id="df-mp-compaction">' +
              ['', 'off', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh'].map((ef) => '<option value="' + ef + '"' + ((m.compactionEffort || '') === ef ? ' selected' : '') + '>' + esc(ef || t('common.default')) + '</option>').join('') +
            '</select></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.supported_efforts')) + '</label><input type="text" id="df-mp-efforts" value="' + esc((m.thinking?.efforts || ['low', 'medium', 'high']).join(', ')) + '" /></div>' +
        '</div>' +
        '<div class="grid-2">' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.price_in')) + '</label><input type="number" id="df-mp-pin" min="0" step="any" value="' + esc(m.pricing?.inputPerM ?? '') + '" /></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.price_out')) + '</label><input type="number" id="df-mp-pout" min="0" step="any" value="' + esc(m.pricing?.outputPerM ?? '') + '" /></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.price_cache_read')) + '</label><input type="number" id="df-mp-pcr" min="0" step="any" value="' + esc(m.pricing?.cacheReadPerM ?? '') + '" /></div>' +
          '<div class="field" style="margin:0;"><label>' + esc(t('model.price_cache_write')) + '</label><input type="number" id="df-mp-pcw" min="0" step="any" value="' + esc(m.pricing?.cacheCreatePerM ?? '') + '" /></div>' +
        '</div>' +
        '<div class="field" style="margin:0;"><label>' + esc(t('model.system_prompt')) + '</label><textarea id="df-mp-sys" rows="3">' + esc(m.systemPrompt || '') + '</textarea></div>' +
      '</div>' +
      '<div class="df-hub-sheet-foot">' +
        '<button type="button" class="btn btn-primary" id="df-mparam-apply">' + esc(t('hub.apply_group_btn', { count: cnt })) + '</button>' +
        '<button type="button" class="btn" id="df-hub-sheet-cancel">' + esc(t('common.cancel')) + '</button>' +
      '</div>';
  }
}

async function dfHubRunToolTest(g, mid) {
  const donor = g.providers.find((p) => p.enabled) || g.providers[0];
  if (!donor) return;
  const tKey = g.id + '::' + mid;
  dfHub.testingToolKey = tKey;
  const btn = $('#df-mparam-test-tools');
  if (btn) { btn.disabled = true; btn.textContent = t('hub.testing_one'); }
  try {
    const res = await api('/api/test-tools', 'POST', {
      providerId: donor.id,
      modelId: mid,
      baseUrl: donor.baseUrl,
      api: donor.api,
      auth: donor.auth,
      apiKey: donor.apiKey || '',
      accountId: donor.accountId || '',
      customHeaders: donor.customHeaders || {},
    });
    const ok = !!res.ok;
    dfHub.toolTestResults[tKey] = { ok, ms: Number(res.latencyMs || 0), error: res.error || '' };
    if (ok) toast(t('provider.tool_ok', { provider: res.providerId || donor.id, model: res.modelId || mid, ms: res.latencyMs || 0 }));
    else toast(t('provider.tool_failed', { error: res.error || 'Error' }), 'err');
  } catch (err) {
    dfHub.toolTestResults[tKey] = { ok: false, ms: 0, error: err.message || 'error' };
    toast(t('provider.tool_error', { error: err.message || 'error' }), 'err');
  } finally {
    dfHub.testingToolKey = '';
    const b2 = $('#df-mparam-test-tools');
    if (b2) { b2.disabled = false; b2.textContent = t('common.test_tools'); }
    const stat = $('#df-mparam-tool-stat');
    const tr = dfHub.toolTestResults[tKey];
    if (stat && tr) {
      stat.innerHTML = tr.ok
        ? '<span class="df-stat ok"><span class="df-sdot"></span>OK ' + (tr.ms ? tr.ms + 'ms' : '') + '</span>'
        : '<span class="df-stat err"><span class="df-sdot"></span>' + esc(dfShortLabel(tr.error || 'Error', 28)) + '</span>';
    }
    renderDfConnectHub();
  }
}

function dfHubApplyGroupTech() {
  const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
  if (!g || !g.providers.length) return;
  const baseUrl = ($('#df-tech-url')?.value || '').trim();
  if (!baseUrl) {
    toast(t('bulk.err_url'), 'err');
    return;
  }
  const apiType = $('#df-tech-api')?.value || 'openai-compatible';
  const authMode = $('#df-tech-auth')?.value || 'bearer';
  const acctId = ($('#df-tech-acctid')?.value || '').trim();
  const headers = {};
  dfAll('#df-tech-headers .df-hdr-row').forEach((row) => {
    const k = (row.querySelector('[data-hdr-k]')?.value || '').trim();
    const v = (row.querySelector('[data-hdr-v]')?.value || '').trim();
    if (k) headers[k] = v;
  });
  const firstPid = g.providers[0].id;
  g.providers.forEach((p) => {
    p.baseUrl = baseUrl;
    p.api = apiType;
    p.auth = authMode;
    if (acctId) p.accountId = acctId;
    else delete p.accountId;
    if (Object.keys(headers).length) p.customHeaders = { ...headers };
    else delete p.customHeaders;
  });
  // Re-anchor activeGroupId in case baseUrl or api changed for a Custom Provider
  const updatedGroup = dfHubBuildGroups().find((x) => x.providers.some((p) => p.id === firstPid));
  if (updatedGroup) dfHub.activeGroupId = updatedGroup.id;

  dfHubCloseSheet();
  markDirty(true);
  renderProviders();
  rerenderRoutingFormPreservingDrafts();
  renderDfConnectHub();
  toast(t('hub.tech_applied_toast', { count: g.providers.length }), 'ok');
}

function dfHubApplyModelParams() {
  const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
  if (!g || !g.providers.length || !dfHub.sheet || dfHub.sheet.type !== 'model') return;
  const mid = dfHub.sheet.mid;

  const parsePrice = (sel) => {
    const raw = ($(sel)?.value || '').trim();
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return NaN;
    return n;
  };
  const pin = parsePrice('#df-mp-pin');
  const pout = parsePrice('#df-mp-pout');
  const pcr = parsePrice('#df-mp-pcr');
  const pcw = parsePrice('#df-mp-pcw');
  if ([pin, pout, pcr, pcw].some((n) => Number.isNaN(n))) {
    toast(t('model.pricing_error'), 'err');
    return;
  }
  const pricing = {};
  if (pin !== null) pricing.inputPerM = pin;
  if (pout !== null) pricing.outputPerM = pout;
  if (pcr !== null) pricing.cacheReadPerM = pcr;
  if (pcw !== null) pricing.cacheCreatePerM = pcw;

  const inputs = [];
  if ($('#df-mp-in-text')?.checked) inputs.push('text');
  if ($('#df-mp-in-img')?.checked) inputs.push('image');
  if ($('#df-mp-in-vid')?.checked) inputs.push('video');
  if (!inputs.length) inputs.push('text');

  const roles = [];
  if ($('#df-mp-role-orch')?.checked) roles.push('orchestrator');
  if ($('#df-mp-role-exec')?.checked) roles.push('executor');

  const name = ($('#df-mp-name')?.value || '').trim() || mid;
  const ctxVal = Number($('#df-mp-ctx')?.value || 0);
  const maxVal = Number($('#df-mp-max')?.value || 0);
  const thinkMode = $('#df-mp-think')?.value || 'off';
  const defEffort = ($('#df-mp-effort')?.value || '').trim() || 'high';
  const budget = Math.max(0, Number($('#df-mp-budget')?.value || 0) || 0);
  const efforts = String($('#df-mp-efforts')?.value || '')
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const compaction = $('#df-mp-compaction')?.value || '';
  const sysPrompt = $('#df-mp-sys')?.value || '';
  const supportsTools = Boolean($('#df-mp-tools')?.checked);
  const reasoning = Boolean($('#df-mp-reason')?.checked);
  const preserveReasoning = Boolean($('#df-mp-pres-reason')?.checked);

  g.providers.forEach((p) => {
    for (const m of (p.models || [])) {
      if (m.id !== mid) continue;
      m.name = name;
      if (ctxVal > 0) m.contextWindow = ctxVal;
      if (maxVal > 0) m.maxTokens = maxVal;
      m.inputs = inputs.slice();
      m.supportsTools = supportsTools;
      m.reasoning = reasoning;
      if (preserveReasoning) m.preserveReasoning = true;
      else delete m.preserveReasoning;
      m.thinking = {
        mode: thinkMode,
        efforts: efforts.length ? efforts.slice() : ['low', 'medium', 'high'],
        defaultLevel: defEffort,
        ...(thinkMode === 'enabled' && budget > 0 ? { budgetTokens: budget } : {}),
      };
      if (compaction) m.compactionEffort = compaction;
      else delete m.compactionEffort;
      if (sysPrompt.trim()) m.systemPrompt = sysPrompt;
      else delete m.systemPrompt;
      if (Object.keys(pricing).length) m.pricing = { ...pricing };
      else delete m.pricing;
      if (roles.length === 1) m.roles = roles.slice();
      else delete m.roles;
    }
  });

  dfHubCloseSheet();
  markDirty(true);
  renderProviders();
  rerenderRoutingFormPreservingDrafts();
  renderDfConnectHub();
  toast(t('hub.model_applied_toast', { id: mid, count: g.providers.length }), 'ok');
}

function initDfConnectHub() {
  const filterEl = $('#df-hub-filter');
  if (filterEl) {
    filterEl.onchange = () => {
      dfHub.filter = filterEl.value || 'all';
      renderDfConnectHub();
    };
  }
  const searchEl = $('#df-hub-search');
  if (searchEl) {
    searchEl.oninput = () => {
      dfHub.query = searchEl.value || '';
      renderDfConnectHub();
    };
  }
  const clearEl = $('#df-hub-search-clear');
  if (clearEl) {
    clearEl.onclick = () => {
      dfHub.query = '';
      if (searchEl) searchEl.value = '';
      renderDfConnectHub();
    };
  }

  const hubRoot = $('#df-connect-hub');
  if (!hubRoot || typeof hubRoot.addEventListener !== 'function') return;

  hubRoot.addEventListener('click', async (e) => {
    const tgt = e.target;
    if (!tgt || !tgt.closest) return;

    if (tgt.closest('#df-hub-add-anth')) {
      dfOpenBulkModalForHub({ presetKey: 'custom', name: '', baseUrl: '', api: 'anthropic-messages', auth: 'apiKey', sourceModels: [], lockEndpoint: false, isCustomCreate: true });
      return;
    }
    if (tgt.closest('#df-hub-add-oai')) {
      dfOpenBulkModalForHub({ presetKey: 'custom', name: '', baseUrl: '', api: 'openai-compatible', auth: 'bearer', sourceModels: [], lockEndpoint: false, isCustomCreate: true });
      return;
    }
    if (tgt.closest('#df-hub-scan-local')) {
      const legacyScan = $('#btn-detect-local');
      if (legacyScan && typeof legacyScan.click === 'function') legacyScan.click();
      return;
    }
    const testAllBtn = tgt.closest('[data-hub-testall]');
    if (testAllBtn) {
      dfHubRunTestAll(testAllBtn.getAttribute('data-hub-testall'));
      return;
    }
    const gsw = tgt.closest('[data-hub-gsw]');
    if (gsw) {
      e.stopPropagation();
      const gid = gsw.getAttribute('data-hub-gsw');
      const g = dfHubBuildGroups().find((x) => x.id === gid);
      if (!g || !g.providers.length) return;
      const nextOn = !g.enabled;
      g.providers.forEach((p) => { p.enabled = nextOn; });
      markDirty(true);
      renderProviders();
      rerenderRoutingFormPreservingDrafts();
      renderDfConnectHub();
      toast(nextOn
        ? t('hub.group_toggled_on', { name: g.name, count: g.providers.length })
        : t('hub.group_toggled_off', { name: g.name, count: g.providers.length }));
      return;
    }
    const openCard = tgt.closest('[data-hub-open]');
    if (openCard) {
      dfHub.activeGroupId = openCard.getAttribute('data-hub-open') || '';
      dfHub.editingPid = '';
      dfHub.pickerOpen = false;
      dfHub.pickerModels = [];
      dfHubCloseSheet();
      renderDfConnectHub();
      return;
    }
    if (tgt.closest('#df-hub-back')) {
      dfHub.activeGroupId = '';
      dfHub.editingPid = '';
      dfHub.pickerOpen = false;
      dfHubCloseSheet();
      renderDfConnectHub();
      return;
    }
    if (tgt.closest('#df-hub-open-tech')) {
      if (dfHub.sheet && dfHub.sheet.type === 'groupTech') dfHubCloseSheet();
      else { dfHub.sheet = { type: 'groupTech' }; renderDfHubSheet(); }
      return;
    }
    if (tgt.closest('#df-hub-add-key') || tgt.closest('#df-hub-empty-add')) {
      const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
      if (!g) return;
      const models = dfHubUniqueGroupModels(g);
      dfOpenBulkModalForHub({
        presetKey: g.presetKey,
        name: g.name,
        baseUrl: g.baseUrl,
        api: g.api,
        auth: g.auth,
        sourceModels: models.length ? models : g.defaultModels,
        lockEndpoint: true,
        isCustomCreate: false,
      });
      return;
    }
    if (tgt.closest('#df-hub-fetch-models')) {
      const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
      if (g) dfHubFetchGroupModels(g);
      return;
    }
    const pickChip = tgt.closest('[data-hub-pickm]');
    if (pickChip) {
      const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
      const mid = pickChip.getAttribute('data-hub-pickm');
      const mObj = (dfHub.pickerModels || []).find((x) => x.id === mid);
      if (g && mObj) dfHubToggleGroupModel(g, mObj);
      return;
    }
    const rmModelBtn = tgt.closest('[data-hub-rm-model]');
    if (rmModelBtn) {
      e.stopPropagation();
      const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
      const mid = rmModelBtn.getAttribute('data-hub-rm-model');
      if (g && mid) {
        dfHubToggleGroupModel(g, { id: mid });
        toast(t('hub.model_removed_toast', { id: mid, count: g.providers.length }), 'ok');
      }
      return;
    }
    const openModelChip = tgt.closest('[data-hub-open-model]');
    if (openModelChip) {
      const mid = openModelChip.getAttribute('data-hub-open-model');
      if (mid) {
        if (dfHub.sheet && dfHub.sheet.type === 'model' && dfHub.sheet.mid === mid) dfHubCloseSheet();
        else { dfHub.sheet = { type: 'model', mid }; renderDfHubSheet(); }
      }
      return;
    }
    const asw = tgt.closest('[data-hub-asw]');
    if (asw) {
      const pid = asw.getAttribute('data-hub-asw');
      const p = (state.config?.providers || []).find((x) => x.id === pid);
      if (p) {
        p.enabled = !p.enabled;
        markDirty(true);
        renderProviders();
        rerenderRoutingFormPreservingDrafts();
        renderDfConnectHub();
      }
      return;
    }
    const ahide = tgt.closest('[data-hub-ahide]');
    if (ahide) {
      const pid = ahide.getAttribute('data-hub-ahide');
      const p = (state.config?.providers || []).find((x) => x.id === pid);
      if (p && (p.models || []).length) {
        const allHid = p.models.every((m) => m.hidden);
        p.models.forEach((m) => { if (allHid) delete m.hidden; else m.hidden = true; });
        markDirty(true);
        renderProviders();
        renderDfConnectHub();
      }
      return;
    }
    const aedit = tgt.closest('[data-hub-aedit]');
    if (aedit) {
      const pid = aedit.getAttribute('data-hub-aedit');
      dfHub.editingPid = dfHub.editingPid === pid ? '' : pid;
      renderDfConnectHub();
      return;
    }
    const atest = tgt.closest('[data-hub-atest]');
    if (atest) {
      const pid = atest.getAttribute('data-hub-atest');
      const p = (state.config?.providers || []).find((x) => x.id === pid);
      if (p) {
        const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
        const gMid = g ? (dfHubUniqueGroupModels(g)[0]?.id || '') : '';
        const cleanLabel = dfHubCleanAcctLabel(p.name, g?.name || '', p.id);
        atest.disabled = true;
        atest.textContent = t('hub.testing_one');
        const ok = await dfHubTestProvider(p, gMid);
        renderDfConnectHub();
        const tr = dfHub.testResults[p.id] || {};
        toast(ok
          ? (cleanLabel + ': OK' + (tr.ms ? ' (' + tr.ms + 'ms)' : ''))
          : (cleanLabel + ': ' + (tr.error || 'Error')), ok ? 'ok' : 'err');
      }
      return;
    }
    const adel = tgt.closest('[data-hub-adel]');
    if (adel) {
      const pid = adel.getAttribute('data-hub-adel');
      const idx = (state.config?.providers || []).findIndex((x) => x.id === pid);
      if (idx >= 0) {
        state.config.providers.splice(idx, 1);
        if (dfHub.editingPid === pid) dfHub.editingPid = '';
        markDirty(true);
        renderProviders();
        rerenderRoutingFormPreservingDrafts();
        renderDfConnectHub();
      }
    }
  });

  hubRoot.addEventListener('input', (e) => {
    const tgt = e.target;
    if (!tgt) return;
    if (tgt.id === 'df-hub-mfilter') {
      dfHub.pickerFilter = tgt.value || '';
      const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
      const pl = $('#df-hub-picker-list');
      if (g && pl) pl.innerHTML = dfHubPickerChipsHtml(g);
      return;
    }
    const ename = tgt.getAttribute?.('data-hub-ename');
    if (ename) {
      const p = (state.config?.providers || []).find((x) => x.id === ename);
      if (p) { p.name = tgt.value; markDirty(true); }
      return;
    }
    const ekey = tgt.getAttribute?.('data-hub-ekey');
    if (ekey) {
      const p = (state.config?.providers || []).find((x) => x.id === ekey);
      if (p) { p.apiKey = tgt.value; markDirty(true); }
    }
  });

  const scrimEl = $('#df-hub-sheet-scrim');
  if (scrimEl) scrimEl.onclick = dfHubCloseSheet;

  const sheetEl = $('#df-hub-sheet');
  if (sheetEl && typeof sheetEl.addEventListener === 'function') {
    sheetEl.addEventListener('click', (e) => {
      const tgt = e.target;
      if (!tgt || !tgt.closest) return;
      if (tgt.closest('#df-hub-sheet-close') || tgt.closest('#df-hub-sheet-cancel')) {
        dfHubCloseSheet();
        return;
      }
      if (tgt.closest('#df-tech-add-hdr')) {
        const list = $('#df-tech-headers');
        if (list) list.insertAdjacentHTML('beforeend', dfHubHdrRowHtml('', ''));
        return;
      }
      const rmHdr = tgt.closest('[data-hdr-rm]');
      if (rmHdr) {
        rmHdr.closest('.df-hdr-row')?.remove?.();
        return;
      }
      if (tgt.closest('#df-tech-apply')) {
        dfHubApplyGroupTech();
        return;
      }
      if (tgt.closest('#df-mparam-test-tools')) {
        const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
        if (g && dfHub.sheet && dfHub.sheet.type === 'model') {
          dfHubRunToolTest(g, dfHub.sheet.mid);
        }
        return;
      }
      if (tgt.closest('#df-mparam-delete')) {
        const g = dfHubBuildGroups().find((x) => x.id === dfHub.activeGroupId);
        if (g && dfHub.sheet && dfHub.sheet.type === 'model') {
          const mid = dfHub.sheet.mid;
          dfHubCloseSheet();
          dfHubToggleGroupModel(g, { id: mid });
          toast(t('hub.model_removed_toast', { id: mid, count: g.providers.length }), 'ok');
        }
        return;
      }
      if (tgt.closest('#df-mparam-apply')) {
        dfHubApplyModelParams();
      }
    });
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dfHub.sheet) dfHubCloseSheet();
    });
  }
}