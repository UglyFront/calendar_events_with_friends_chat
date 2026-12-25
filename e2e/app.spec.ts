import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';

const PASSWORD = 'secret123';

interface TestUser {
  name: string;
  login: string;
  email: string;
  password: string;
}

function makeUser(name: string, role: string): TestUser {
  const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 10_000)}`;
  const login = `${role}_${suffix}`;
  return { name, login, email: `${login}@example.com`, password: PASSWORD };
}

async function register(page: Page, user: TestUser): Promise<void> {
  await page.goto('/auth');
  await page.getByRole('tab', { name: 'Регистрация' }).click();
  await page.getByLabel('Как вас зовут').fill(user.name);
  await page.getByLabel('Логин', { exact: true }).fill(user.login);
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Пароль', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(user.name.split(' ')[0]);
}

async function newUserPage(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({
    baseURL: baseURL ?? 'http://localhost:5173',
    viewport: { width: 1440, height: 900 },
    locale: 'ru-RU',
    permissions: ['microphone'],
  });
  return context.newPage();
}

function toISODate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function tomorrowISO(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return toISODate(date);
}

const MONTH_NAMES = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

/** Выбор даты в кастомном поповере-календаре: навигация по месяцам + клик по дню. */
async function pickDate(dialog: Locator, iso: string): Promise<void> {
  const [year, month] = iso.split('-').map(Number);
  const targetIndex = year * 12 + (month - 1);
  await dialog.getByLabel('Дата').click();
  const pop = dialog.page().locator('.picker-pop--date');
  await expect(pop).toBeVisible();

  for (let step = 0; step < 36; step += 1) {
    const title = ((await pop.locator('.picker-head__title').textContent()) ?? '').trim();
    const [monthName, yearText] = title.split(' ');
    const currentIndex = Number(yearText) * 12 + MONTH_NAMES.indexOf(monthName);
    if (currentIndex === targetIndex) break;
    await pop
      .getByRole('button', { name: currentIndex < targetIndex ? 'Следующий месяц' : 'Предыдущий месяц' })
      .click();
  }

  await pop.locator(`button[data-iso="${iso}"]`).click();
  await expect(pop).toHaveCount(0);
}

/** Выбор времени в кастомном поповере: час + минута (минута подтверждает и закрывает). */
async function pickTime(dialog: Locator, label: string, time: string): Promise<void> {
  const [hours, minutes] = time.split(':');
  await dialog.getByLabel(label, { exact: true }).click();
  const pop = dialog.page().locator('.picker-pop--time');
  await expect(pop).toBeVisible();
  await pop.locator(`button[data-hour="${hours}"]`).click();
  await pop.locator(`button[data-minute="${minutes}"]`).click();
  await expect(pop).toHaveCount(0);
}

test.describe('Повод — основные сценарии', () => {
  test('регистрация, главная страница и календарь с оригинальной сеткой', async ({ page }) => {
    const user = makeUser('Аня Смирнова', 'anya');

    // Неавторизованного пользователя ведёт на /auth
    await page.goto('/');
    await expect(page).toHaveURL(/\/auth$/);

    await register(page, user);

    // Главная: приветствие и пустое состояние
    await expect(page.getByText('Впереди — тишина в календаре')).toBeVisible();
    await expect(page.locator('.hero-empty').getByRole('button', { name: 'Создать событие' })).toBeVisible();

    // Календарь: сетка из 42 ячеек, переключение месяцев, выбор дня
    await page.locator('.side-link', { hasText: 'Календарь' }).click();
    await expect(page).toHaveURL(/\/calendar$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Календарь' })).toBeVisible();
    await expect(page.locator('.cal-cell')).toHaveCount(42);

    const title = page.locator('.cal-picker__trigger');
    const initialTitle = (await title.textContent())?.trim() ?? '';
    await page.getByRole('button', { name: 'Следующий месяц' }).first().click();
    await expect(title).not.toHaveText(initialTitle);

    // Поповер выбора месяца и года
    await title.click();
    await expect(page.locator('.cal-picker__pop')).toBeVisible();
    await page.locator('.cal-picker__month', { hasText: 'Декабрь' }).click();
    await expect(title).toContainText('Декабрь');
    await expect(page.locator('.cal-picker__pop')).toBeHidden();

    // Возвращаемся к сегодняшнему дню
    await page.getByRole('button', { name: 'Сегодня', exact: true }).click();
    const todayCell = page.locator('.cal-cell.is-today');
    await expect(todayCell).toHaveClass(/is-selected/);
    const todayPanelTitle = (await page.locator('.day-panel__title').textContent())?.trim() ?? '';

    // Прошедшие даты заблокированы: клик не меняет выбранный день
    const pastCell = page.locator('.cal-cell.is-past').first();
    await expect(pastCell).toHaveAttribute('aria-disabled', 'true');
    // force: true — обходим проверку actionability Playwright (aria-disabled),
    // имитируя клик пользователя по заблокированной ячейке.
    await pastCell.click({ force: true });
    await expect(pastCell).not.toHaveClass(/is-selected/);
    await expect(todayCell).toHaveClass(/is-selected/);
    await expect(page.locator('.day-panel__title')).toHaveText(todayPanelTitle);

    // Клик по сегодняшнему дню обновляет панель справа
    await todayCell.click();
    await expect(todayCell).toHaveClass(/is-selected/);
    await expect(page.locator('.day-panel__title')).toHaveText(todayPanelTitle);
    await expect(page.getByText('Ничего не запланировано')).toBeVisible();

    // Каркас приложения: документ не выше вьюпорта (скроллится .app__main),
    // сайдбар занимает всю высоту экрана — нет «хвоста» страницы под фиксированными элементами
    const shell = await page.evaluate(() => {
      const main = document.querySelector('.app__main') as HTMLElement | null;
      const sidebar = document.querySelector('.sidebar') as HTMLElement | null;
      return {
        viewportHeight: window.innerHeight,
        docScrollHeight: document.documentElement.scrollHeight,
        mainOverflowY: main ? getComputedStyle(main).overflowY : '',
        mainHeight: main ? main.clientHeight : 0,
        sidebarHeight: sidebar ? Math.round(sidebar.getBoundingClientRect().height) : 0,
      };
    });
    expect(shell.docScrollHeight).toBeLessThanOrEqual(shell.viewportHeight + 1);
    expect(shell.mainOverflowY).toBe('auto');
    expect(shell.mainHeight).toBe(shell.viewportHeight);
    expect(shell.sidebarHeight).toBe(shell.viewportHeight);
  });

  test('друзья, заявки, личный чат и сообщения в реальном времени', async ({ browser, baseURL }) => {
    const anya = makeUser('Аня Смирнова', 'anya');
    const boris = makeUser('Борис Петров', 'boris');

    const anyaPage = await newUserPage(browser, baseURL);
    const borisPage = await newUserPage(browser, baseURL);

    await register(anyaPage, anya);
    await register(borisPage, boris);

    // Борис ищет Аню и отправляет заявку
    await borisPage.locator('.side-link', { hasText: 'Друзья' }).click();
    await expect(borisPage).toHaveURL(/\/friends$/);
    await borisPage.getByLabel('Поиск пользователей').fill(anya.login);
    const foundRow = borisPage.locator('.find-row', { hasText: anya.name });
    await expect(foundRow).toBeVisible();
    await foundRow.getByRole('button', { name: 'Добавить' }).click();
    await expect(borisPage.getByText('Заявка отправлена').first()).toBeVisible();
    await expect(foundRow.getByText('Заявка отправлена')).toBeVisible();

    // Аня видит входящую заявку и принимает её
    await anyaPage.locator('.side-link', { hasText: 'Друзья' }).click();
    await anyaPage.reload();
    const incomingRow = anyaPage.locator('.request-row', { hasText: boris.name });
    await expect(incomingRow).toBeVisible();
    await incomingRow.getByRole('button', { name: 'Принять' }).click();
    await expect(anyaPage.getByText(`${boris.name} теперь у вас в друзьях`)).toBeVisible();

    // У Ани появился друг
    const friendRow = anyaPage.locator('.friend-row', { hasText: boris.name });
    await expect(friendRow).toBeVisible();

    // Борис открывает чат с Аней из списка друзей
    await borisPage.reload();
    const anyaRow = borisPage.locator('.friend-row', { hasText: anya.name });
    await expect(anyaRow).toBeVisible();
    await anyaRow.getByRole('button', { name: `Написать ${anya.name}` }).click();
    await expect(borisPage).toHaveURL(/\/chats\/friend-\d+$/);
    await expect(borisPage.locator('.chat-head__title')).toHaveText(anya.name);

    // Борис пишет первое сообщение
    const borisComposer = borisPage.getByLabel('Текст сообщения');
    await borisComposer.fill('Привет! Как дела?');
    await borisComposer.press('Enter');
    await expect(borisPage.locator('.msg__text', { hasText: 'Привет! Как дела?' })).toBeVisible();

    // Аня видит непрочитанный чат в списке и открывает его
    await anyaPage.locator('.side-link', { hasText: 'Чаты' }).click();
    const anyaChatItem = anyaPage.locator('.chat-item', { hasText: boris.name });
    await expect(anyaChatItem).toBeVisible();
    await expect(anyaChatItem.locator('.chat-item__unread')).toHaveText('1');
    await anyaChatItem.click();
    await expect(anyaPage).toHaveURL(/\/chats\/friend-\d+$/);
    await expect(anyaPage.locator('.msg__text', { hasText: 'Привет! Как дела?' })).toBeVisible();

    // Аня отвечает — Борис получает сообщение по WebSocket без перезагрузки
    const anyaComposer = anyaPage.getByLabel('Текст сообщения');
    await anyaComposer.fill('Привет-привет! Всё отлично');
    await anyaComposer.press('Enter');
    await expect(borisPage.locator('.msg__text', { hasText: 'Привет-привет! Всё отлично' })).toBeVisible();

    // Борис видит «печатает…», пока Аня набирает текст
    await anyaComposer.fill('Скоро увидимся');
    await expect(borisPage.locator('.chat-typing')).toContainText('Аня');
    await anyaComposer.fill('');

    // Голосовое сообщение: запись с микрофона → загрузка → плеер у обоих участников
    await anyaPage.getByRole('button', { name: 'Записать голосовое сообщение' }).click();
    await expect(anyaPage.locator('.composer__recording')).toBeVisible();
    await anyaPage.waitForTimeout(1300);
    await expect(anyaPage.locator('.composer__rec-time')).not.toHaveText('00:00');
    await anyaPage.getByRole('button', { name: 'Отправить голосовое сообщение' }).click();
    await expect(anyaPage.locator('.composer__recording')).toBeHidden({ timeout: 15_000 });
    await expect(anyaPage.locator('.msg__audio')).toBeVisible({ timeout: 15_000 });
    await expect(borisPage.locator('.msg__audio')).toBeVisible({ timeout: 15_000 });

    // Drag&drop файла в чат: оверлей → загрузка (файл шифруется на сервере) → изображение у обоих
    const tinyPngBase64 =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await anyaPage.evaluate(
      ({ b64, name }) => {
        const binary = atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const dt = new DataTransfer();
        dt.items.add(new File([bytes], name, { type: 'image/png' }));
        (window as unknown as { __povodDt?: DataTransfer }).__povodDt = dt;
        const target = document.querySelector('.chat-conversation') as HTMLElement;
        target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
        target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      },
      { b64: tinyPngBase64, name: 'drop.png' },
    );
    await expect(anyaPage.locator('.chat-dropzone')).toBeVisible();
    await expect(anyaPage.locator('.chat-dropzone')).toContainText('Отпустите, чтобы отправить файл');
    await anyaPage.evaluate(() => {
      const dt = (window as unknown as { __povodDt?: DataTransfer }).__povodDt;
      delete (window as unknown as { __povodDt?: DataTransfer }).__povodDt;
      const target = document.querySelector('.chat-conversation') as HTMLElement;
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });
    await expect(anyaPage.locator('.chat-dropzone')).toHaveCount(0);
    const droppedImageAnya = anyaPage.locator('.msg__image').last();
    const droppedImageBoris = borisPage.locator('.msg__image').last();
    await expect(droppedImageAnya).toBeVisible({ timeout: 15_000 });
    await expect(droppedImageBoris).toBeVisible({ timeout: 15_000 });
    await expect(droppedImageAnya).toHaveAttribute('src', /^blob:/);
    await expect
      .poll(() => droppedImageAnya.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

    // Непрочитанных у Ани больше нет
    await expect(anyaPage.locator('.chat-item__unread')).toHaveCount(0);

    await anyaPage.context().close();
    await borisPage.context().close();
  });

  test('событие: создание, приглашение, RSVP, чат события, редактирование и удаление', async ({
    browser,
    baseURL,
  }) => {
    const anya = makeUser('Аня Смирнова', 'anya');
    const boris = makeUser('Борис Петров', 'boris');

    const anyaPage = await newUserPage(browser, baseURL);
    const borisPage = await newUserPage(browser, baseURL);

    await register(anyaPage, anya);
    await register(borisPage, boris);

    // Сначала подружим Аню и Бориса (через API интерфейса)
    await borisPage.locator('.side-link', { hasText: 'Друзья' }).click();
    await borisPage.getByLabel('Поиск пользователей').fill(anya.login);
    await borisPage.locator('.find-row', { hasText: anya.name }).getByRole('button', { name: 'Добавить' }).click();
    await anyaPage.locator('.side-link', { hasText: 'Друзья' }).click();
    await anyaPage.reload();
    await anyaPage
      .locator('.request-row', { hasText: boris.name })
      .getByRole('button', { name: 'Принять' })
      .click();
    await expect(anyaPage.locator('.friend-row', { hasText: boris.name })).toBeVisible();

    // Аня переходит в календарь и открывает форму события
    await anyaPage.locator('.side-link', { hasText: 'Календарь' }).click();
    await anyaPage.getByRole('button', { name: 'Новое событие' }).click();
    const form = anyaPage.getByRole('dialog');
    await expect(form).toBeVisible();

    const eventName = 'Ужин с друзьями';
    const date = tomorrowISO();
    await form.getByLabel('Название').fill(eventName);
    await form.getByLabel('Описание').fill('Собираемся в любимом кафе, обсуждаем планы на выходные.');

    // Esc внутри поповера выбора даты закрывает только поповер, модалка остаётся открытой
    await form.getByLabel('Дата').click();
    await expect(anyaPage.locator('.picker-pop--date')).toBeVisible();
    await anyaPage.keyboard.press('Escape');
    await expect(anyaPage.locator('.picker-pop--date')).toHaveCount(0);
    await expect(form).toBeVisible();

    await pickDate(form, date);
    await pickTime(form, 'Начало', '19:00');
    await pickTime(form, 'Окончание', '21:00');
    await expect(form.getByLabel('Дата')).not.toContainText('Выберите дату');
    await form.getByRole('button', { name: new RegExp(boris.name) }).click();
    await form.getByRole('button', { name: 'Создать событие' }).click();

    await expect(anyaPage.getByText(/Событие создано/)).toBeVisible();
    await expect(anyaPage.getByRole('dialog')).toHaveCount(0);

    // Событие появилось в панели выбранного дня и в календаре
    const dayEvent = anyaPage.locator('.day-event', { hasText: eventName });
    await expect(dayEvent).toBeVisible();
    await expect(anyaPage.locator('.cal-chip', { hasText: eventName })).toBeVisible();

    // Валидация формы: конец раньше начала
    await anyaPage.getByRole('button', { name: 'Добавить событие' }).click();
    const invalidForm = anyaPage.getByRole('dialog');
    await invalidForm.getByLabel('Название').fill('Некорректное событие');
    await pickTime(invalidForm, 'Начало', '20:00');
    await pickTime(invalidForm, 'Окончание', '19:00');
    await invalidForm.getByRole('button', { name: 'Создать событие' }).click();
    await expect(invalidForm.getByText('Окончание должно быть позже начала')).toBeVisible();
    await invalidForm.getByRole('button', { name: 'Отмена' }).click();
    await expect(anyaPage.getByRole('dialog')).toHaveCount(0);

    // Борис видит приглашение на главной и отвечает «Я пойду»
    await borisPage.goto('/');
    await expect(borisPage.locator('.hero-event')).toContainText(eventName);
    await expect(borisPage.locator('.hero-event')).toContainText('Вас пригласили');
    await borisPage.locator('.hero-event').getByRole('button', { name: 'Я пойду' }).click();
    await expect(borisPage.getByText('Отлично, ждём вас!')).toBeVisible();
    await expect(borisPage.locator('.hero-event')).not.toContainText('Вас пригласили');

    // Борис переходит в чат события и пишет сообщение
    await borisPage.locator('.hero-event').getByRole('button', { name: 'Чат события' }).click();
    await expect(borisPage).toHaveURL(/\/chats\/event-\d+$/);
    await expect(borisPage.locator('.chat-head__title')).toHaveText(eventName);
    const borisComposer = borisPage.getByLabel('Текст сообщения');
    await borisComposer.fill('Во сколько встречаемся?');
    await borisComposer.press('Enter');
    await expect(borisPage.locator('.msg__text', { hasText: 'Во сколько встречаемся?' })).toBeVisible();

    // Аня открывает чат события из списка чатов и отвечает — Борис получает ответ в реальном времени
    await anyaPage.locator('.side-link', { hasText: 'Чаты' }).click();
    const eventChatItem = anyaPage.locator('.chat-item', { hasText: eventName });
    await expect(eventChatItem).toBeVisible();
    await eventChatItem.click();
    await expect(anyaPage.locator('.msg__text', { hasText: 'Во сколько встречаемся?' })).toBeVisible();
    const anyaComposer = anyaPage.getByLabel('Текст сообщения');
    await anyaComposer.fill('В семь вечера');
    await anyaComposer.press('Enter');
    await expect(borisPage.locator('.msg__text', { hasText: 'В семь вечера' })).toBeVisible();

    // Аня открывает событие из календаря, редактирует его
    await anyaPage.locator('.side-link', { hasText: 'Календарь' }).click();
    await anyaPage.locator('.day-event', { hasText: eventName }).click();
    const details = anyaPage.getByRole('dialog');
    await expect(details.locator('.event-view__title')).toHaveText(eventName);
    await expect(details.locator('.event-view__desc')).toContainText('Собираемся в любимом кафе');

    // Открытая модалка блокирует прокрутку документа: под оверлеем не остаётся «хвоста» страницы
    const scrollLock = await anyaPage.evaluate(() => {
      const overlay = document.querySelector('.modal-overlay')?.getBoundingClientRect();
      return {
        htmlScrollHeight: document.documentElement.scrollHeight,
        viewportHeight: window.innerHeight,
        bodyPosition: document.body.style.position,
        htmlOverflow: document.documentElement.style.overflow,
        rootOverflow: getComputedStyle(document.getElementById('root') as HTMLElement).overflow,
        overlayCovers: Boolean(
          overlay &&
            overlay.top <= 0 &&
            overlay.left <= 0 &&
            overlay.bottom >= window.innerHeight &&
            overlay.right >= window.innerWidth,
        ),
      };
    });
    expect(scrollLock.htmlScrollHeight).toBeLessThanOrEqual(scrollLock.viewportHeight + 1);
    expect(scrollLock.bodyPosition).toBe('fixed');
    expect(scrollLock.htmlOverflow).toBe('hidden');
    expect(scrollLock.rootOverflow).toBe('hidden');
    expect(scrollLock.overlayCovers).toBe(true);

    await details.getByRole('button', { name: 'Редактировать' }).click();

    const editForm = anyaPage.getByRole('dialog');
    await expect(editForm.getByLabel('Название')).toHaveValue(eventName);
    await editForm.getByLabel('Название').fill('Большой ужин');
    await editForm.getByRole('button', { name: 'Сохранить изменения' }).click();
    await expect(anyaPage.getByText('Изменения сохранены')).toBeVisible();
    await expect(anyaPage.getByRole('dialog').locator('.event-view__title')).toHaveText('Большой ужин');

    // Проверяем участников и статус Бориса в деталях
    const participants = anyaPage.getByRole('dialog').locator('.participant');
    await expect(participants).toHaveCount(2);
    await expect(participants.filter({ hasText: boris.name })).toContainText('Идёт');

    // Удаление события с подтверждением
    await anyaPage.getByRole('dialog').getByRole('button', { name: 'Удалить', exact: true }).click();
    const confirm = anyaPage.getByRole('dialog').last();
    await expect(confirm).toContainText('Удалить событие?');
    await confirm.getByRole('button', { name: 'Удалить событие' }).click();
    await expect(anyaPage.getByText('Событие удалено')).toBeVisible();
    await expect(anyaPage.getByRole('dialog')).toHaveCount(0);
    // После закрытия всех модалок блокировка прокрутки снята
    await expect
      .poll(() =>
        anyaPage.evaluate(() => ({
          modalOpen: document.documentElement.classList.contains('modal-open'),
          bodyPosition: document.body.style.position,
          htmlOverflow: document.documentElement.style.overflow,
        })),
      )
      .toEqual({ modalOpen: false, bodyPosition: '', htmlOverflow: '' });
    await expect(anyaPage.locator('.day-event', { hasText: 'Большой ужин' })).toHaveCount(0);

    await anyaPage.context().close();
    await borisPage.context().close();
  });

  test('профиль: имя, статус и сохранение после перезагрузки', async ({ page }) => {
    const user = makeUser('Тестер Профиля', 'tester');
    await register(page, user);

    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1, name: 'Профиль' })).toBeVisible();
    await expect(page.locator('.profile-card__name')).toHaveText(user.name);
    // Собственный статус присутствия: Online, пока открыт WebSocket
    await expect(page.locator('.profile-card__meta')).toContainText('в сети');

    await page.locator('#profile-name').fill('Новое Имя');
    await page.locator('#profile-status').fill('Готов к подвигам');
    await page.getByRole('button', { name: 'Сохранить изменения' }).click();

    await expect(page.getByText('Профиль обновлён')).toBeVisible();
    await expect(page.locator('.profile-card__name')).toHaveText('Новое Имя');
    await expect(page.locator('.profile-card__status')).toHaveText('Готов к подвигам');

    await page.reload();
    await expect(page.locator('.profile-card__name')).toHaveText('Новое Имя');
    await expect(page.locator('.profile-card__status')).toHaveText('Готов к подвигам');
    await expect(page.locator('.side-user__text strong')).toHaveText('Новое Имя');

    // Выход из аккаунта
    await page.getByRole('button', { name: 'Выйти', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Выйти', exact: true }).click();
    await expect(page).toHaveURL(/\/auth$/);
  });
});

test.describe('Мобильная версия', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('мобильная навигация, календарь и создание события', async ({ page }) => {
    const user = makeUser('Мобильный Пользователь', 'mobile');
    await register(page, user);

    const mobileNav = page.getByRole('navigation', { name: 'Мобильная навигация' });
    await expect(mobileNav).toBeVisible();

    await mobileNav.locator('.mobile-link', { hasText: 'Календарь' }).click();
    await expect(page).toHaveURL(/\/calendar$/);
    await expect(page.locator('.cal-cell')).toHaveCount(42);

    await page.getByRole('button', { name: 'Новое событие' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('dialog').getByLabel('Название')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Закрыть' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await mobileNav.locator('.mobile-link', { hasText: 'Чаты' }).click();
    await expect(page).toHaveURL(/\/chats$/);
    await expect(page.getByText('Пока нет чатов')).toBeVisible();
  });
});

test.describe('Тёмная тема', () => {
  test.use({ colorScheme: 'dark' });

  test('по умолчанию следует системной теме, переключается и запоминает выбор', async ({ page }) => {
    const user = makeUser('Тёмный Пользователь', 'dark');
    await register(page, user);

    // Система тёмная — приложение стартует в тёмной теме без ручного выбора
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const themeButton = page.locator('.sidebar__theme');
    await expect(themeButton).toHaveAttribute('aria-label', 'Включить светлую тему');

    // Ручное переключение на светлую и сохранение выбора после перезагрузки
    await themeButton.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('.sidebar__theme')).toHaveAttribute('aria-label', 'Включить тёмную тему');

    // Возврат к системной теме в профиле — снова тёмная, т.к. система тёмная
    await page.goto('/profile');
    await page
      .getByRole('group', { name: 'Тема интерфейса' })
      .getByRole('button', { name: 'Как в системе' })
      .click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.sidebar__theme')).toHaveAttribute('aria-label', 'Включить светлую тему');
  });
});

