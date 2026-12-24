// Riconosce l'avviso "limite di utilizzo raggiunto" nella pagina di Claude, GPT o Gemini.
// Ignora i messaggi della conversazione, così parlare di limiti non fa comparire il pulsante.
const LIMIT = () => {
  const re = /((hour|session|weekly|usage|message) limit reached|you[’']ve (reached|hit) your [^.]{0,30}limit|out of (free )?messages|exceed the length limit|limite [^.]{0,30}raggiunto|hai (raggiunto|esaurito) [^.]{0,30}(limite|messaggi)|messaggi (gratuiti )?(sono )?(esauriti|terminati)|limite [^.]{0,30}atteinte|avez atteint [^.]{0,30}limite|plus de messages gratuits|лимит[^.]{0,30}(достигнут|исчерпан)|(достигли|исчерпали)[^.]{0,30}лимит|(已达|达到)[^。]{0,15}(限制|上限)|(限额|额度)[^。]{0,6}(用完|用尽))/i;
  const skip = 'nav,aside,[contenteditable="true"],textarea,[data-testid="user-message"],.font-claude-response,.font-claude-message,[data-message-author-role],message-content,user-query';
  const box = [...document.querySelectorAll('[contenteditable="true"], textarea')].find(e => e.offsetParent && e.clientWidth > 200);
  const top = box && box.getBoundingClientRect().top;
  const near = new Set(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const p = n.parentElement;
    if (p && !p.closest('script,style,' + skip)) { near.add(p); if (p.parentElement) near.add(p.parentElement); }
  }
  const hits = [...near].filter(e => {
    const text = e.textContent;
    if (text.length > 220 || !re.test(text) || e.closest(skip)) return false;
    const r = e.getBoundingClientRect();
    // l'avviso sta vicino alla casella del messaggio
    return r.height > 0 && (!box || Math.abs(top - r.bottom) < 260);
  });
  // il testo più lungo è l'avviso intero, con l'orario
  return hits.map(e => e.textContent).sort((a, b) => b.length - a.length)[0] || '';
};
module.exports = `(${LIMIT})()`;
