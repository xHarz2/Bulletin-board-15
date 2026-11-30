// Vue 3 через CDN: підключається одним тегом <script> і не потребує збірки

// Власний сервер (server/server.js)
const API_URL = '/api/posts';

const DESCRIPTION_MAX = 200;

// Час показу позначки "Нове", мс
const NEW_BADGE_TIME = 4000;

// Оголошення: { id, title, category, description, date }

const LS_KEY = 'boardPosts';
const LS_MIGRATED_KEY = 'boardPostsMigrated';

// Зберігає оголошення в localStorage
function saveToLocalStorage(items) {
    localStorage.setItem(LS_KEY, JSON.stringify(items));
}

// Читає оголошення з localStorage
function loadFromLocalStorage() {
    try {
        const raw = localStorage.getItem(LS_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (error) {
        console.error('Пошкоджені дані в localStorage:', error);
        return [];
    }
}

const DB_NAME = 'NeighborhoodBoardDB';
const DB_VERSION = 1;
const STORE_NAME = 'posts';

// Відкриває базу і створює сховище posts
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: 'id' });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Додає або оновлює оголошення
async function addItem(item) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

// Оновлює оголошення
async function updateItem(item) {
    return addItem(item);
}

// Повертає всі оголошення
async function getAllItems() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

// Видаляє оголошення за id
async function deleteItem(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

// Одноразова міграція з localStorage в IndexedDB
async function migrateFromLocalStorage() {
    if (localStorage.getItem(LS_MIGRATED_KEY) === 'true') {
        return;
    }

    const stored = await getAllItems();
    const oldItems = loadFromLocalStorage();

    if (stored.length === 0 && oldItems.length > 0) {
        for (const item of oldItems) {
            await addItem(item);
        }
        localStorage.setItem(LS_MIGRATED_KEY, 'true');
        console.log(`Перенесено з localStorage в IndexedDB: ${oldItems.length}`);
    }
}

// Кількість днів від дати
function daysSince(dateString) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const date = new Date(dateString + 'T00:00:00');
    return Math.round((today - date) / (1000 * 60 * 60 * 24));
}

// Сьогоднішня дата (РРРР-ММ-ДД)
function todayString() {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${month}-${day}`;
}

// renderAds() з ПР7 замінено компонентом AdCard

// Картка оголошення (у стрічці і на сторінці деталей)
const AdCard = {
    props: {
        id: Number,
        title: String,
        category: String,
        description: String,
        daysAgo: Number,
        deletable: Boolean,
        isNew: Boolean,
        detailed: Boolean
    },
    emits: ['delete'],
    data() {
        return { expanded: false };
    },
    computed: {
        shortTitle() {
            return this.title.length > 30 ? this.title.slice(0, 30) + '...' : this.title;
        },
        badgeClass() {
            const classes = {
                'Речі': 'badge-items',
                'Послуги': 'badge-services',
                'Тварини': 'badge-animals',
                'З мережі': 'badge-online'
            };
            return classes[this.category] || '';
        },
        imgSrc() {
            // Екрануємо слово для URL, щоб символи на кшталт & чи # не ламали адресу
            const imgText = encodeURIComponent(this.title.split(' ')[0]);
            return `https://placehold.co/400x200/EEE/31343C?text=${imgText}`;
        },
        detailLink() {
            return `#/posts/${this.id}`;
        }
    },
    template: `
        <article class="card" :class="{ outdated: daysAgo > 14, 'card--new': isNew, 'card--detailed': detailed }">
            <div class="card-badges">
                <span class="badge" :class="badgeClass">{{ category }}</span>
                <span v-if="isNew" class="badge badge-new">Нове</span>
            </div>

            <h2 v-if="detailed">{{ title }}</h2>
            <h3 v-else><a :href="detailLink" data-link>{{ shortTitle }}</a></h3>

            <img :src="imgSrc" :alt="title">

            <div class="card-actions">
                <button v-if="description && !detailed" type="button" class="btn-details" @click="expanded = !expanded">
                    {{ expanded ? 'Сховати деталі' : 'Показати деталі' }}
                </button>
                <button v-if="deletable" type="button" class="btn-delete" @click="$emit('delete', id)">
                    Видалити
                </button>
            </div>
            <!-- Опис лише як текст ({{ }} екранує HTML), переноси рядків - через CSS -->
            <p v-if="description && (expanded || detailed)" class="card-description">{{ description }}</p>

            <p v-if="daysAgo !== undefined">Опубліковано днів тому: {{ daysAgo }}</p>
        </article>
    `
};

// Форма нового оголошення
const NewAdForm = {
    emits: ['add'],
    data() {
        return {
            title: '',
            category: '',
            description: '',
            date: todayString()
        };
    },
    computed: {
        charsLeft() {
            return DESCRIPTION_MAX - this.description.length;
        },
        maxDate() {
            return todayString();
        }
    },
    methods: {
        // Заголовок не може бути з одних пробілів
        checkTitle(event) {
            const input = event.target;
            if (input.value !== '' && input.value.trim() === '') {
                input.setCustomValidity('Заголовок не може складатися лише з пробілів');
            } else {
                input.setCustomValidity('');
            }
        },
        submit() {
            this.$emit('add', {
                title: this.title.trim(),
                category: this.category,
                description: this.description.trim(),
                date: this.date
            });
        }
    },
    template: `
        <form id="add-ad-form" class="add-form" @submit.prevent="submit">
            <h2>Нове оголошення</h2>

            <label for="ad-title">Заголовок:</label>
            <input type="text" id="ad-title" v-model="title" @input="checkTitle" maxlength="100" required>

            <label for="ad-category">Категорія:</label>
            <select id="ad-category" v-model="category" required>
                <option value="">-- оберіть категорію --</option>
                <option value="Речі">Речі</option>
                <option value="Послуги">Послуги</option>
                <option value="Тварини">Тварини</option>
            </select>

            <label for="ad-description">Опис:</label>
            <textarea id="ad-description" v-model="description" rows="4" :maxlength="${DESCRIPTION_MAX}"></textarea>
            <span class="char-counter">Залишилось символів: {{ charsLeft }}</span>

            <label for="ad-date">Дата публікації:</label>
            <input type="date" id="ad-date" v-model="date" :max="maxDate" required>

            <div class="form-actions">
                <button type="submit">Опублікувати</button>
                <a href="#/" data-link class="back-link">Скасувати</a>
            </div>
        </form>
    `
};

// Головний застосунок
const app = Vue.createApp({
    components: { AdCard, NewAdForm },
    data() {
        return {
            apiAds: [],
            savedAds: [],
            loading: false,
            errorMessage: '',
            storageMessage: '',
            useIndexedDB: true,
            newAdId: null,
            apiLoaded: false,
            savedLoaded: false,
            categoryFilter: 'all',
            // Поточна сторінка: home, detail, new, notFound
            page: 'home',
            params: {}
        };
    },
    computed: {
        // Усі оголошення, найновіші вгорі
        ads() {
            const saved = this.savedAds.map(ad => ({
                ...ad,
                daysAgo: daysSince(ad.date),
                deletable: true
            }));
            return [...saved, ...this.apiAds]
                .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
                .map(ad => ({ ...ad, isNew: ad.id === this.newAdId }));
        },
        visibleAds() {
            if (this.categoryFilter === 'all') {
                return this.ads;
            }
            return this.ads.filter(ad => ad.category === this.categoryFilter);
        },
        activeCount() {
            return this.visibleAds.filter(ad => !(ad.daysAgo > 14)).length;
        },
        currentAd() {
            const id = Number(this.params.id);
            return this.ads.find(ad => ad.id === id) || null;
        },
        dataLoaded() {
            return this.apiLoaded && this.savedLoaded;
        }
    },
    methods: {
        // Викликається роутером
        showPage(page, params = {}) {
            this.page = page;
            this.params = params;
        },
        fromServer(post) {
            return {
                id: post.id,
                title: post.title,
                category: post.category,
                description: post.description,
                date: post.date,
                daysAgo: daysSince(post.date)
            };
        },
        // Завантаження оголошень з сервера
        async loadData() {
            this.loading = true;
            this.errorMessage = '';

            try {
                const response = await fetch(API_URL);
                if (!response.ok) {
                    throw new Error(`Сервер відповів кодом ${response.status}`);
                }
                const data = await response.json();

                this.apiAds = data.map(post => this.fromServer(post));
            } catch (error) {
                this.errorMessage = 'Оголошення тимчасово недоступні. Спробуйте пізніше.';
                console.error('Помилка завантаження оголошень:', error);
            } finally {
                this.loading = false;
                this.apiLoaded = true;
            }
        },
        // Відкриття бази і читання збережених оголошень
        async initStorage() {
            try {
                await openDB();
                await migrateFromLocalStorage();
                this.savedAds = await getAllItems();
            } catch (error) {
                this.useIndexedDB = false;
                this.storageMessage = 'Локальна база даних недоступна, оголошення зберігаються лише в localStorage.';
                console.error('Помилка відкриття IndexedDB:', error);
                this.savedAds = loadFromLocalStorage();
            } finally {
                this.savedLoaded = true;
            }
        },
        async refreshSaved() {
            if (this.useIndexedDB) {
                this.savedAds = await getAllItems();
            }
            saveToLocalStorage(this.savedAds);
        },
        onAdd(ad) {
            navigate('/');
            this.addAd(ad);
        },
        // Надсилає нове оголошення на сервер
        async addAd(ad) {
            this.storageMessage = '';
            try {
                const response = await fetch(API_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(ad)
                });

                if (!response.ok) {
                    const result = await response.json();
                    this.storageMessage = `Сервер не прийняв оголошення: ${result.error}`;
                    return;
                }

                const created = await response.json();
                this.showNewAd(created.id);
                this.apiAds = [...this.apiAds, this.fromServer(created)];
            } catch (error) {
                // Сервер недоступний - зберігаємо локально
                console.error('Не вдалося надіслати оголошення на сервер:', error);
                this.storageMessage = 'Сервер недоступний, оголошення збережено лише в цьому браузері.';
                await this.addLocalAd(ad);
            }
        },
        // Зберігає оголошення в IndexedDB
        async addLocalAd(ad) {
            const newAd = { id: Date.now(), ...ad };
            try {
                if (this.useIndexedDB) {
                    await addItem(newAd);
                } else {
                    this.savedAds = [...this.savedAds, newAd];
                }
                this.showNewAd(newAd.id);
                await this.refreshSaved();
            } catch (error) {
                this.storageMessage = 'Не вдалося зберегти оголошення.';
                console.error('Помилка збереження:', error);
            }
        },
        // Позначка "Нове" на кілька секунд
        showNewAd(id) {
            this.newAdId = id;
            clearTimeout(this.newBadgeTimer);
            this.newBadgeTimer = setTimeout(() => {
                this.newAdId = null;
            }, NEW_BADGE_TIME);

            this.$nextTick(() => {
                if (this.$refs.listTop) {
                    this.$refs.listTop.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            });
        },
        async deleteAd(id) {
            try {
                if (this.useIndexedDB) {
                    await deleteItem(id);
                } else {
                    this.savedAds = this.savedAds.filter(ad => ad.id !== id);
                }
                await this.refreshSaved();
            } catch (error) {
                this.storageMessage = 'Не вдалося видалити оголошення.';
                console.error('Помилка видалення:', error);
            }
        },
        async deleteFromDetail(id) {
            await this.deleteAd(id);
            navigate('/');
        }
    },
    mounted() {
        this.initStorage();
        this.loadData();
    },
    unmounted() {
        clearTimeout(this.newBadgeTimer);
    },
    template: `
        <!-- Стрічка -->
        <template v-if="page === 'home'">
            <section id="filter">
                <h2>Фільтр за категорією</h2>
                <form @submit.prevent>
                    <label for="category-select">Оберіть категорію:</label>
                    <select id="category-select" v-model="categoryFilter">
                        <option value="all">Всі оголошення</option>
                        <option value="Речі">Речі</option>
                        <option value="Послуги">Послуги</option>
                        <option value="Тварини">Тварини</option>
                    </select>
                </form>
            </section>

            <section id="ads">
                <h2>Оголошення</h2>

                <div class="list-controls" ref="listTop">
                    <button type="button" class="btn-reload" :disabled="loading" @click="loadData">Оновити</button>
                    <p class="load-status" :class="{ error: errorMessage }" role="status">
                        {{ loading ? 'Завантаження...' : errorMessage }}
                    </p>
                </div>

                <p v-if="storageMessage" class="storage-status">{{ storageMessage }}</p>

                <p id="listings-count">Активних оголошень: {{ activeCount }}</p>

                <div class="cards-grid">
                    <ad-card
                        v-for="ad in visibleAds"
                        :key="ad.id"
                        :id="ad.id"
                        :title="ad.title"
                        :category="ad.category"
                        :description="ad.description"
                        :days-ago="ad.daysAgo"
                        :deletable="ad.deletable"
                        :is-new="ad.isNew"
                        @delete="deleteAd"
                    ></ad-card>
                </div>
            </section>
        </template>

        <!-- Деталі оголошення -->
        <section v-else-if="page === 'detail'" class="detail-page">
            <a href="#/" data-link class="back-link">← До стрічки</a>

            <ad-card
                v-if="currentAd"
                :key="currentAd.id"
                :id="currentAd.id"
                :title="currentAd.title"
                :category="currentAd.category"
                :description="currentAd.description"
                :days-ago="currentAd.daysAgo"
                :deletable="currentAd.deletable"
                detailed
                @delete="deleteFromDetail"
            ></ad-card>
            <p v-else-if="!dataLoaded">Завантаження...</p>
            <div v-else class="not-found">
                <h2>Оголошення не знайдено</h2>
                <p>Можливо, його вже видалили.</p>
            </div>
        </section>

        <!-- Нове оголошення -->
        <section v-else-if="page === 'new'">
            <new-ad-form @add="onAdd"></new-ad-form>
        </section>

        <!-- Не знайдено -->
        <section v-else class="not-found">
            <h2>Сторінку не знайдено</h2>
            <p>Такої сторінки на дошці немає.</p>
            <a href="#/" data-link>Перейти на головну</a>
        </section>
    `
});

const adsApp = app.mount('#app');

// View-функції: показують потрібну сторінку в #app
function renderHome() {
    adsApp.showPage('home');
}

function renderPostDetail(params) {
    adsApp.showPage('detail', params);
}

function renderNewPost() {
    adsApp.showPage('new');
}

function renderNotFound() {
    adsApp.showPage('notFound');
}

// Таблиця маршрутів (:id - параметр)
const routes = [
    { path: '/', view: renderHome },
    { path: '/posts/:id', view: renderPostDetail },
    { path: '/new', view: renderNewPost }
];

// Знаходить маршрут і параметри шляху
function matchRoute(path) {
    const pathParts = path.split('/').filter(Boolean);

    for (const route of routes) {
        const routeParts = route.path.split('/').filter(Boolean);
        if (routeParts.length !== pathParts.length) continue;

        const params = {};
        const isMatch = routeParts.every((part, i) => {
            if (part.startsWith(':')) {
                params[part.slice(1)] = decodeURIComponent(pathParts[i]);
                return true;
            }
            return part === pathParts[i];
        });

        if (isMatch) return { view: route.view, params };
    }
    return null;
}

// Підсвічує поточний пункт меню
function updateActiveLinks(path) {
    document.querySelectorAll('header nav a[data-link]').forEach(link => {
        link.classList.toggle('active', link.getAttribute('href') === '#' + path);
    });
}

let currentPath = null;

// Роутер: показує сторінку за хешем
function router() {
    const path = location.hash.slice(1) || '/';

    if (path === currentPath) return;
    currentPath = path;

    const match = matchRoute(path);

    if (match) {
        match.view(match.params);
    } else {
        renderNotFound();
    }

    updateActiveLinks(path);
    window.scrollTo(0, 0);
}

// Перехід без перезавантаження
function navigate(path) {
    if (location.hash !== '#' + path) {
        location.hash = path;
    }
    router();
}

// Перехоплюємо кліки по посиланнях data-link
document.addEventListener('click', event => {
    const link = event.target.closest('a[data-link]');
    if (!link) return;

    event.preventDefault();
    navigate(link.getAttribute('href').slice(1));
});

// Кнопки «назад»/«вперед»
window.addEventListener('hashchange', router);

router();
