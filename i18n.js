// Testi di HubAI nelle 5 lingue. Usato sia dall'interfaccia sia da main.js. Ordine: en, it, ru, zh, fr
(root => {
  const LANGS = [
    { id: 'en', name: 'English', locale: 'en-US' },
    { id: 'it', name: 'Italiano', locale: 'it-IT' },
    { id: 'ru', name: 'Русский', locale: 'ru-RU' },
    { id: 'zh', name: '中文', locale: 'zh-CN' },
    { id: 'fr', name: 'Français', locale: 'fr-FR' }
  ];
  const T = {
    choose: ['Choose your language', 'Scegli la lingua', 'Выберите язык', '选择语言', 'Choisissez votre langue'],
    later: ['You can change it later in Settings', 'Potrai cambiarla nelle Impostazioni', 'Позже его можно изменить в настройках', '之后可在设置中更改', 'Modifiable ensuite dans les Paramètres'],
    confirm: ['Continue', 'Continua', 'Продолжить', '继续', 'Continuer'],
    prev: ['Previous language', 'Lingua precedente', 'Предыдущий язык', '上一种语言', 'Langue précédente'],
    next: ['Next language', 'Lingua successiva', 'Следующий язык', '下一种语言', 'Langue suivante'],
    language: ['Language', 'Lingua', 'Язык', '语言', 'Langue'],
    changeLang: ['Change language', 'Cambia lingua', 'Сменить язык', '更改语言', 'Changer de langue'],
    sidebar: ['Sidebar (Ctrl+B)', 'Barra laterale (Ctrl+B)', 'Боковая панель (Ctrl+B)', '侧边栏 (Ctrl+B)', 'Barre latérale (Ctrl+B)'],
    back: ['Back', 'Indietro', 'Назад', '后退', 'Retour'],
    forward: ['Forward', 'Avanti', 'Вперёд', '前进', 'Suivant'],
    reload: ['Reload', 'Ricarica', 'Обновить', '重新加载', 'Actualiser'],
    newAccount: ['New account', 'Nuovo account', 'Новый аккаунт', '新建账号', 'Nouveau compte'],
    namePh: ['Name (optional) + Enter', 'Nome (facoltativo) + Invio', 'Имя (необязательно) + Enter', '名称（可选）+ 回车', 'Nom (facultatif) + Entrée'],
    settings: ['Settings', 'Impostazioni', 'Настройки', '设置', 'Paramètres'],
    accountsBack: ['Back to accounts', 'Torna agli account', 'К аккаунтам', '返回账号', 'Retour aux comptes'],
    folder: ['Folder: ', 'Cartella: ', 'Папка: ', '文件夹：', 'Dossier : '],
    autoSave: ['Auto-save', 'Salvataggio automatico', 'Автосохранение', '自动保存', 'Enregistrement auto'],
    autoHint: ['Saves chats as you use them', 'Salva le chat mentre le usi', 'Сохраняет чаты во время работы', '使用时保存对话', 'Enregistre les discussions à l’usage'],
    saveNow: ['Save chat now', 'Salva chat ora', 'Сохранить чат', '立即保存对话', 'Enregistrer maintenant'],
    note: ['Insert a note', 'Inserisci una nota', 'Вставить заметку', '插入笔记', 'Insérer une note'],
    openFolder: ['Open folder', 'Apri cartella', 'Открыть папку', '打开文件夹', 'Ouvrir le dossier'],
    changeVault: ['Change vault', 'Cambia vault', 'Сменить хранилище', '更换仓库', 'Changer de coffre'],
    look: ['Appearance', 'Aspetto', 'Оформление', '外观', 'Apparence'],
    xmas: ['Christmas theme', 'Tema natalizio', 'Рождественская тема', '圣诞主题', 'Thème de Noël'],
    xmasHint: ['Lights, red and gold', 'Luci, rosso e oro', 'Гирлянды, красный и золотой', '彩灯、红色与金色', 'Guirlandes, rouge et or'],
    snow: ['Snow', 'Neve', 'Снег', '飘雪', 'Neige'],
    snowHint: ['Falls with the Christmas theme', 'Cade con il tema natalizio', 'Идёт с рождественской темой', '随圣诞主题飘落', 'Tombe avec le thème de Noël'],
    linkTitle: ['Sign in with a link', 'Accesso con link', 'Вход по ссылке', '链接登录', 'Connexion par lien'],
    linkHint: ['For the link you get by email. Press Enter.', 'Per il link che ricevi via email. Premi Invio.', 'Для ссылки из письма. Нажмите Enter.', '用于邮件中收到的链接。按回车。', 'Pour le lien reçu par e-mail. Appuyez sur Entrée.'],
    linkLabel: ['Sign-in link', 'Link di accesso', 'Ссылка для входа', '登录链接', 'Lien de connexion'],
    updates: ['Updates', 'Aggiornamenti', 'Обновления', '更新', 'Mises à jour'],
    tokenPh: ['GitHub token + Enter', 'Token GitHub + Invio', 'Токен GitHub + Enter', 'GitHub 令牌 + 回车', 'Jeton GitHub + Entrée'],
    pinned: ['Pinned', 'Fissati', 'Закреплённые', '已置顶', 'Épinglés'],
    accounts: ['Accounts', 'Account', 'Аккаунты', '账号', 'Comptes'],
    account: ['Account', 'Account', 'Аккаунт', '账号', 'Compte'],
    close: ['Close tab (Ctrl+W)', 'Chiudi scheda (Ctrl+W)', 'Закрыть вкладку (Ctrl+W)', '关闭标签页 (Ctrl+W)', 'Fermer l’onglet (Ctrl+W)'],
    options: ['Options', 'Opzioni', 'Параметры', '选项', 'Options'],
    pin: ['Pin', 'Fissa', 'Закрепить', '置顶', 'Épingler'],
    unpin: ['Unpin', 'Togli dai fissati', 'Открепить', '取消置顶', 'Désépingler'],
    rename: ['Rename', 'Rinomina', 'Переименовать', '重命名', 'Renommer'],
    remove: ['Remove', 'Rimuovi', 'Удалить', '移除', 'Supprimer'],
    sure: ['Confirm removal?', 'Confermi la rimozione?', 'Точно удалить?', '确认移除？', 'Confirmer la suppression ?'],
    loading: ['Loading…', 'Carico…', 'Загрузка…', '加载中…', 'Chargement…'],
    saved: ['Chat saved', 'Chat salvata', 'Чат сохранён', '对话已保存', 'Discussion enregistrée'],
    openFirst: ['Open a conversation first', 'Apri prima una conversazione', 'Сначала откройте беседу', '请先打开一个对话', 'Ouvrez d’abord une conversation'],
    downloading: ['Downloading v{v} · {p}%', 'Scarico v{v} · {p}%', 'Загрузка v{v} · {p}%', '正在下载 v{v} · {p}%', 'Téléchargement v{v} · {p}%'],
    ready: ['Update to v{v}', 'Aggiornamento v{v}', 'Обновление v{v}', '更新到 v{v}', 'Mise à jour v{v}'],
    installing: ['Installing and restarting…', 'Installo e riavvio…', 'Установка и перезапуск…', '正在安装并重启…', 'Installation et redémarrage…'],
    failed: ['Failed, try again', 'Non riuscito, riprova', 'Ошибка, повторите', '失败，请重试', 'Échec, réessayez'],
    version: ['Installed version: ', 'Versione installata: ', 'Установленная версия: ', '当前版本：', 'Version installée : '],
    badToken: ['Token missing or invalid', 'Token mancante o non valido', 'Токен отсутствует или неверен', '令牌缺失或无效', 'Jeton absent ou invalide'],
    tokenSaved: ['Token saved', 'Token salvato', 'Токен сохранён', '令牌已保存', 'Jeton enregistré'],
    tokenNot: ['Token not saved', 'Token non salvato', 'Токен не сохранён', '令牌未保存', 'Jeton non enregistré'],
    badLink: ['Invalid link', 'Link non valido', 'Неверная ссылка', '链接无效', 'Lien non valide'],
    refused: ['Link refused: it is not from one of the three AIs', 'Link rifiutato: non è di una delle tre AI', 'Ссылка отклонена: она не от одного из трёх ИИ', '链接已拒绝：不属于这三个 AI', 'Lien refusé : il ne vient pas d’une des trois IA'],
    cancel: ['Cancel', 'Annulla', 'Отмена', '取消', 'Annuler'],
    open: ['Open', 'Apri', 'Открыть', '打开', 'Ouvrir'],
    openIn: ['Open the link in {n}?', 'Aprire il link in {n}?', 'Открыть ссылку в {n}?', '在 {n} 中打开链接？', 'Ouvrir le lien dans {n} ?'],
    warn: ['Open it only if you requested it: someone else’s link can sign you into their account.', 'Aprilo solo se lo hai richiesto tu: un link di un’altra persona può farti entrare nel suo account.', 'Открывайте, только если сами её запрашивали: чужая ссылка может выполнить вход в аккаунт другого человека.', '仅当是你本人请求时才打开：他人的链接可能让你登录到对方账号。', 'Ouvrez-le seulement si vous l’avez demandé : le lien d’un tiers peut vous connecter à son compte.'],
    notes: ['Notes', 'Note', 'Заметки', '笔记', 'Notes']
  };
  const translate = (lang, key, vars = {}) => {
    const s = T[key][Math.max(LANGS.findIndex(l => l.id === lang), 0)];
    return s.replace(/\{(\w)\}/g, (m, k) => vars[k]);
  };
  const api = { LANGS, T, translate };
  if (typeof module === 'object') module.exports = api; else root.I18N = api;
})(this);
