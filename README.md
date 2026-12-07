<div align="center">

# Student Management App

### Лабораторная работа № 6 · Веб-программирование · Университет ИТМО

**Система управления студентами с версионированием данных, постоянным журналом действий и уведомлениями в реальном времени.**

![Java 21](https://img.shields.io/badge/Java-21-E76F00?style=flat-square&logo=openjdk&logoColor=white)
![Jakarta EE 11](https://img.shields.io/badge/Jakarta%20EE-11-34495E?style=flat-square)
![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![SvelteKit 2](https://img.shields.io/badge/SvelteKit-2-FF3E00?style=flat-square&logo=svelte&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![WebRTC](https://img.shields.io/badge/WebRTC-DataChannel-333333?style=flat-square&logo=webrtc&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)

**SCD Type 4 · Transactional Outbox · JWT · SSR · CSV Streaming**

[О проекте](#about) · [Архитектура](#architecture) · [База данных](#database) · [Быстрый старт](#quick-start) · [API](#api) · [Тестирование](#testing)

</div>

---

<a id="about"></a>
## 1. О проекте

**Student Management App** — учебное веб-приложение для ведения списка студентов и управления сведениями об их проживании в общежитиях. Система развивается последовательно в рамках лабораторных работ курса веб-программирования Университета ИТМО.

В лабораторной работе № 6 к существующему Java Backend и клиентской части на SvelteKit добавлен самостоятельный сервис на Node.js. Он отвечает за обработку событий, CSV-импорт и экспорт, чтение журнала действий и рассылку уведомлений через WebRTC.

Ветка `lab6-scd` развивает эту архитектуру: текущие данные отделены от неизменяемой истории версий, очередь событий не дублирует содержимое исторических записей, а Node.js получает ограниченный доступ к специальному представлению PostgreSQL.

> **Вариант лабораторной работы:** WebRTC. HTTP используется для сигналинга; сами уведомления передаются по RTCDataChannel.

### Возможности

| Направление | Реализация |
| :--- | :--- |
| Пользователи | Регистрация, вход, выход, профиль, обновление токенов |
| Управление студентами | Создание, просмотр, редактирование, логическое удаление и восстановление |
| Работа со списком | Поиск, фильтрация, сортировка, пагинация |
| Контроль доступа | Роли `USER` и `ADMIN`, проверки на серверной стороне |
| История | Полные снимки версий по модели SCD Type 4, append-only хранение |
| События | Transactional Outbox, polling, ACK, повторная обработка при сбоях |
| Реальное время | WebRTC DataChannel, уведомления администраторам, автоматическое переподключение |
| CSV | Потоковый импорт и экспорт, валидация, обработка конфликтов |
| Frontend | SSR, динамические маршруты, middleware, состояния загрузки и ошибок |
| Кеширование | Серверный кеш с инвалидацией после изменений, реактивное обновление списка |
| Развёртывание | Docker Compose, Nginx, постоянный том PostgreSQL |

### Цели архитектуры

- Сохранить бизнес-логику и изменение данных на Java Backend.
- Отделить обработку событий и функции реального времени в Node.js-сервис.
- Хранить историю независимо от доставки уведомлений.
- Не допускать рассогласования текущего состояния, исторического снимка и события.
- Предотвращать перезапись данных устаревшей формой редактирования.
- Предоставить единый HTTP-вход в приложение через Nginx.

<a id="architecture"></a>
## 2. Архитектура

Приложение состоит из **пяти Docker-сервисов**, из которых два являются backend-сервисами с разделённой ответственностью.

```mermaid
flowchart TB
    B["Браузер"] -->|"HTTP :3000"| N["Nginx · reverse proxy"]
    N -->|"/"| F["frontend · SvelteKit :3000"]
    N -->|"/api/java/"| J["backend · Java :8080"]
    N -->|"/api/realtime/"| E["student-events-service · Node.js :3001"]
    F -->|"SSR / Java API"| J
    F -->|"Audit API"| E
    E -->|"Auth / CSV / Outbox / ACK"| J
    E -->|"Инвалидация кеша"| F
    J -->|"Чтение и запись"| P[("PostgreSQL :5432")]
    E -->|"SELECT audit_log"| P
    E <-->|"WebRTC DataChannel · UDP"| B
```

HTTP-запросы проходят через Nginx, а WebRTC-трафик после сигналинга передаётся непосредственно между браузером и Node.js. В Docker опубликован диапазон UDP-портов `50000–50019` для WebRTC.

### Сервисы и зоны ответственности

| Docker-сервис | Технологии | Ответственность |
| :--- | :--- | :--- |
| `frontend` | SvelteKit, Svelte 5, RxJS | SSR, интерфейс, form actions, защита маршрутов, кеширование |
| `backend` | Java 21, Jakarta EE 11, GlassFish, JPA | JWT, авторизация, бизнес-логика, валидация, транзакции, история, изменение БД |
| `student-events-service` | Node.js 22, `node:http`, `pg`, `node-datachannel` | Outbox Consumer, журнал, CSV, WebRTC, инвалидация кеша |
| `postgres` | PostgreSQL 16 | Текущие данные, история, очередь событий, пользователи и токены |
| `nginx` | Nginx | Единая точка входа для HTTP, маршрутизация и проксирование |

Node.js-сервис реализован без Express, NestJS и других HTTP-фреймворков. Для сервера используются встроенные модули Node.js; для PostgreSQL и WebRTC — специализированные библиотеки.

> Исходники Node.js находятся в директории `realtime/`. Имя сервиса в Docker Compose и npm-пакета — `student-events-service`. Публичный префикс `/api/realtime/` сохранён для совместимости.

### Технологический стек

| Уровень | Технологии |
| :--- | :--- |
| Frontend | SvelteKit 2, Svelte 5, Vite 5, RxJS 7 |
| Java Backend | Java 21, Jakarta EE 11, GlassFish 8, Jakarta REST, CDI, JPA, JTA, Bean Validation, Maven |
| Аутентификация | JJWT, JWT, refresh-токены, BCrypt |
| Node.js Backend | Node.js 22, ES Modules, HTTP, Streams, `pg`, `node-datachannel` |
| База данных | PostgreSQL 16, JDBC, SQL, PL/pgSQL |
| Инфраструктура | Docker, Docker Compose, Nginx |
| Тестирование | `node:test`, ручные интеграционные сценарии, SQL-проверки |

<a id="database"></a>
## 3. Модель данных

Основная база данных является источником истины для текущих состояний студентов и истории их изменений. Node.js не имеет права напрямую изменять бизнес-данные.

```mermaid
erDiagram
    USERS ||--o{ REFRESH_TOKENS : "has"
    STUDENTS ||--o{ STUDENTS_HISTORY : "versions"
    STUDENTS_HISTORY ||--o| OUTBOX_EVENTS : "pending event"

    USERS {
        bigint id PK
        varchar username UK
        varchar email UK
        varchar password_hash
        varchar role
        timestamptz created_at
    }
    REFRESH_TOKENS {
        bigint id PK
        bigint user_id FK
        varchar token_hash UK
        timestamptz expires_at
        boolean revoked
    }
    STUDENTS {
        bigint id PK
        bigint version
        varchar fullname
        integer isuid UK
        varchar student_group
        integer dormitorynumber
        integer roomnumber
        date moveindate
        boolean isforeign
        varchar notes
    }
    STUDENTS_HISTORY {
        bigint id PK
        bigint student_id FK
        bigint version
        varchar fullname
        integer isuid
        varchar student_group
        integer dormitorynumber
        integer roomnumber
        date moveindate
        boolean isforeign
        varchar notes
        varchar event_type
        varchar actor
        timestamptz created_at
    }
    OUTBOX_EVENTS {
        bigint history_id PK, FK
    }
    DATASET_REVISION {
        boolean singleton PK
        bigint revision
    }
```

| Объект | Тип | Назначение |
| :--- | :--- | :--- |
| `users` | Таблица | Пользователи, роли, хеши паролей |
| `refresh_tokens` | Таблица | Хеши refresh-токенов и состояние их отзыва |
| `students` | Таблица | Текущие состояния студентов, включая логически удалённых |
| `students_history` | Таблица | Полные неизменяемые снимки версий студентов |
| `outbox_events` | Таблица | Ссылки на исторические снимки, ожидающие обработки |
| `dataset_revision` | Таблица | Единый счётчик изменений для согласованного экспорта CSV |
| `audit_log` | VIEW | Представление истории для Node.js и интерфейса журнала |

На мигрированной базе дополнительно сохраняются `outbox_events_legacy` и `scd_migration_report`; при наличии старой таблицы аудита она архивируется как `audit_log_legacy`. На новой базе эти архивные объекты не требуются.

### 3.1. SCD Type 4

В проекте используется подход **Slowly Changing Dimensions Type 4**: актуальное состояние хранится в основной таблице, а полные снимки версий — в отдельной таблице истории.

- `students` содержит последнюю версию бизнес-данных.
- `students_history` содержит все записанные версии, включая последнюю.
- `UNIQUE (student_id, version)` исключает повторное сохранение одной версии.
- Исторический снимок связан с основной записью внешним ключом без каскадного удаления.
- В истории используются обычные реляционные столбцы, а не JSONB-снимки.
- Дата регистрации события хранится в `created_at`; отдельные интервалы `valid_from` / `valid_to` в конечной схеме не нужны.

Пример жизненного цикла одного студента:

| Версия | Комната | Событие | Состояние после события |
| ---: | ---: | :--- | :--- |
| 1 | 101 | `STUDENT_CREATED` | Активен |
| 2 | 202 | `STUDENT_UPDATED` | Активен |
| 3 | 202 | `STUDENT_DELETED` | Удалён логически |
| 4 | 202 | `STUDENT_RESTORED` | Активен |
| 5 | 303 | `STUDENT_UPDATED` | Активен |

```mermaid
stateDiagram-v2
    [*] --> Active: CREATED / BASELINED
    Active --> Active: UPDATED
    Active --> Deleted: DELETED
    Deleted --> Active: RESTORED
```

Сохранение формы без изменения бизнес-полей не создаёт новую запись истории. Начальное значение версии определяется JPA-провайдером и схемой данных; механизм не зависит от того, начинается нумерация с `0` или `1`.

### 3.2. Soft Delete — мягкое удаление и восстановление

Текущее состояние удаления хранится непосредственно в таблице `students`:

```sql
deleted_at TIMESTAMPTZ DEFAULT NULL
```

- `deleted_at IS NULL` — студент активен.
- `deleted_at IS NOT NULL` — студент логически удалён.

При удалении Java выполняет блокировку текущей записи через `SELECT FOR UPDATE`, устанавливает `deleted_at = now()`, увеличивает версию и создаёт исторический снимок `STUDENT_DELETED`.

При восстановлении поле `deleted_at` устанавливается в `NULL`, версия увеличивается и создаётся новый снимок `STUDENT_RESTORED`.

Физическая запись студента сохраняется. Предыдущие исторические снимки не изменяются.

Обычные операции чтения используют условие `deleted_at IS NULL`. Удалённые студенты исключаются из списка, поиска и CSV-экспорта. Запрос карточки удалённого студента возвращает HTTP 404.

Для оптимизации выборки активных студентов предусмотрен частичный индекс:

```sql
CREATE INDEX IF NOT EXISTS idx_students_active_id
    ON students(id)
    WHERE deleted_at IS NULL;
```

Таким образом, для определения текущего статуса студента приложению больше не требуется обращаться к таблице истории.

Согласованность текущего состояния и истории обеспечивается отложенными constraint-триггерами PostgreSQL:

- версия текущей записи совпадает с версией последнего исторического снимка;
- бизнес-поля текущей записи совпадают с последним снимком;
- для удалённого студента `students.deleted_at` совпадает с `students_history.created_at` последнего события `STUDENT_DELETED`;
- для активного студента `deleted_at` равно `NULL`.

Изменение текущей записи, создание исторического снимка, увеличение ревизии набора данных и запись в Transactional Outbox выполняются в одной транзакции.

Уникальность ИСУ распространяется также на удалённых студентов. Повторное создание записи с занятым ИСУ отклоняется. Для возвращения студента необходимо восстановить существующую запись.
### 3.3. Целостность на уровне PostgreSQL

История защищена не только Java-кодом. В PostgreSQL установлены три группы триггеров:

| Механизм | Гарантия |
| :--- | :--- |
| `reject_students_history_mutation()` | Запрещает `UPDATE` и `DELETE` исторических записей |
| `assert_student_history_consistency()` | Проверяет совпадение текущей версии, бизнес-полей, статуса и времени удаления с последним историческим снимком |
| `assert_history_outbox_enqueued()` | Требует наличия записи Outbox при добавлении нового исторического снимка |

Первые проверки выполняются при попытке изменения истории; проверки согласованности и наличия Outbox реализованы отложенными constraint triggers (`DEFERRABLE INITIALLY DEFERRED`). Они срабатывают к моменту фиксации транзакции, когда Java уже записала текущее состояние, историю и событие.

После успешного ACK запись очереди удаляется. Наличие записи Outbox для **старого** снимка не является постоянным инвариантом: неизменяемая история сохраняется независимо от состояния очереди.

> Append-only здесь означает запрет обычных `UPDATE` и `DELETE` исторических строк. Это не защита от администратора БД, который может менять схему, отключать триггеры или выполнять `TRUNCATE`. Суперпользователь предназначен для администрирования, а не для произвольного изменения истории.

<a id="outbox"></a>
## 4. Transactional Outbox

Очередь событий отделена от постоянного журнала. Благодаря этому не требуется повторно сохранять полный снимок студента, время события и автора в `outbox_events`.

```sql
CREATE TABLE outbox_events (
    history_id BIGINT PRIMARY KEY REFERENCES students_history(id)
);
```

### Запись события

Операция создания, изменения, удаления или восстановления выполняется в одной транзакции Java:

1. Изменяется запись в `students`.
2. Создаётся полный снимок в `students_history`.
3. Увеличивается `dataset_revision`.
4. В `outbox_events` добавляется `history_id` нового снимка.
5. PostgreSQL проверяет отложенные ограничения и фиксирует транзакцию.

При ошибке транзакция откатывается, поэтому не должно возникать зафиксированного изменения студента без соответствующей истории и события.

### Обработка события

```mermaid
sequenceDiagram
    participant C as Браузер
    participant J as Java Backend
    participant P as PostgreSQL
    participant N as Node.js Consumer
    participant F as SvelteKit

    C->>J: Изменение студента
    J->>P: BEGIN
    J->>P: students + history + revision + outbox
    J->>P: COMMIT / проверка целостности
    J-->>C: HTTP-ответ
    N->>J: GET /internal/events?limit=100
    J->>P: JOIN outbox_events и students_history
    P-->>J: Необработанные события
    J-->>N: JSON-массив событий
    N->>F: POST /internal/cache/students
    F-->>N: 204 No Content
    N-->>C: WebRTC STUDENT_EVENT
    N->>J: POST /internal/events/{id}/ack
    J->>P: DELETE FROM outbox_events
    J-->>N: 204 No Content
```

Consumer опрашивает Java примерно раз в секунду после завершения предыдущего цикла, получает до 100 событий и обрабатывает их последовательно. Доступ к внутренним эндпоинтам защищён `X-Internal-Token`.

Если обработка прерывается до ACK, событие остаётся в очереди и может быть получено повторно. Повторный ACK безопасен: Java отвечает `204`, даже если соответствующая запись уже отсутствует.

Гарантии следует различать:

- История и очередь сохраняются атомарно в PostgreSQL.
- Обработка очереди допускает повторную доставку при сбоях.
- Инвалидация кеша допускает повторное выполнение.
- Клиент подавляет повторные идентификаторы событий в ограниченном наборе памяти.
- Уведомления WebRTC являются best-effort: отключённые клиенты не получают гарантированного повторного воспроизведения событий. Подтверждение Outbox не означает, что каждый браузер получил сообщение.

### Формат события

Java формирует транспортный JSON из реляционных данных, не сохраняя его повторно в новой очереди:

```json
{
  "eventId": "624",
  "type": "STUDENT_UPDATED",
  "occurredAt": "2026-12-07T10:00:00Z",
  "actor": "admin",
  "student": {
    "id": 623,
    "isuId": 987650,
    "fullName": "SCD Test Student"
  }
}
```

Это пример формата ответа, а не запись реального времени из журнала. `eventId` является строковым представлением идентификатора исторического снимка.

## 5. Конкурентный доступ и версии

Для редактирования студентов используется проверка ожидаемой версии (optimistic concurrency control). Поле `version` связано с JPA-аннотацией `@Version`. В Java операции изменения дополнительно сериализуются блокировкой строки `SELECT ... FOR UPDATE`.

Frontend сохраняет версию, которую пользователь получил при открытии формы, и передаёт её в заголовке `If-Match` при отправке `PUT`. Java также требует этот заголовок для `PATCH`.

```mermaid
sequenceDiagram
    participant A as Администратор A
    participant B as Администратор B
    participant J as Java Backend
    participant P as PostgreSQL

    A->>J: GET /students/623
    J-->>A: version = 4
    B->>J: GET /students/623
    J-->>B: version = 4
    A->>J: PUT, If-Match: 4, room = 303
    J->>P: Запись версии 5 и истории
    J-->>A: 200 OK
    B->>J: PUT, If-Match: 4, room = 404
    J-->>B: 409 Conflict
```

| Ситуация | Поведение |
| :--- | :--- |
| Ожидаемая версия актуальна | Изменение сохраняется |
| Версия устарела | `409 Conflict` |
| Заголовок отсутствует при PUT/PATCH | `428 Precondition Required` |
| Нарушена уникальность ИСУ | `409 Conflict` |
| Изменений бизнес-полей нет | Новый исторический снимок не создаётся |

В текущем API `If-Match` принимает **числовую версию** без кавычек, например `If-Match: 4`. Это собственный контракт приложения, а не полноценная реализация HTTP ETag. Для удаления и восстановления заголовок пока не обязателен; сервер проверяет состояние и использует транзакционную блокировку.

## 6. Журнал действий

Журнал доступен администраторам по маршруту `/audit`.

Node.js читает SQL-представление `audit_log`, которое формируется из `students_history`. API поддерживает пагинацию, фильтр по типу события и поиск по имени автора. На интерфейсе отображаются дата и время (UTC), действие, ФИО, ИСУ и автор.

| Тип | Значение |
| :--- | :--- |
| `STUDENT_CREATED` | Создание студента |
| `STUDENT_UPDATED` | Изменение данных |
| `STUDENT_DELETED` | Логическое удаление |
| `STUDENT_RESTORED` | Восстановление |
| `STUDENT_BASELINED` | Начальный снимок, созданный при миграции |

Исторические значения берутся из соответствующего снимка, а не из текущей записи студента. Журнал не очищается после ACK и не зависит от жизненного цикла Node.js-контейнера.

В новой версии JSONL больше не используется как рабочее хранилище аудита. Старый том `audit_data` оставлен для сохранения архивных данных предыдущей реализации.

<a id="webrtc"></a>
## 7. Уведомления в реальном времени — WebRTC

WebRTC позволяет передавать уведомления по отдельному каналу данных между браузером и Node.js. В проекте не используются WebSocket или сторонний сервер сигналинга для доставки уведомлений.

### Установление соединения

```mermaid
sequenceDiagram
    participant B as Браузер ADMIN
    participant X as Nginx
    participant N as Node.js
    participant J as Java

    B->>B: RTCPeerConnection + DataChannel
    B->>B: SDP offer / ICE gathering
    B->>X: POST /api/realtime/webrtc/offer
    X->>N: HTTP signaling
    N->>J: GET /auth/me
    J-->>N: ADMIN
    N->>N: PeerConnection / SDP answer / ICE
    N-->>X: Answer + ICE candidates
    X-->>B: HTTP-ответ
    B->>B: Remote description + candidates
    B->>N: WebRTC DataChannel student-events
    N-->>B: STUDENT_EVENT
```

- Клиент использует браузерный `RTCPeerConnection`.
- Node.js использует `node-datachannel`.
- SDP offer/answer передаются через HTTP; для установления соединения используются ICE-кандидаты.
- DataChannel имеет имя `student-events`.
- Сигналинг доступен только авторизованным `ADMIN`; проверяются токен, роль и допустимый Origin.
- Перед рассылкой Node.js повторно проверяет пользователя через Java API.
- Клиент автоматически переподключается и фильтрует повторные `eventId`.

По каналу уведомления отправляются с обёрткой `{"type":"STUDENT_EVENT","data":{...}}`. Клиент показывает события создания, изменения, удаления и восстановления. `STUDENT_BASELINED` используется в журнале миграции, а не в пользовательских всплывающих уведомлениях.

### Сетевые требования

Для текущей локальной конфигурации нужен доступный браузеру IPv4-адрес Docker-хоста, заданный в `WEBRTC_HOST_IP`, и открытые UDP-порты `50000–50019`. В данной конфигурации не настроены внешние STUN/TURN-серверы. Поэтому работа через произвольные NAT, VPN и публичные сети не гарантируется.

<a id="csv"></a>
## 8. Импорт и экспорт CSV

CSV-функциональность реализована в `realtime/src/csv/` с использованием потоков Node.js (`Readable`, `Transform`, `pipeline`).

### Формат файла

- Кодировка: UTF-8, поддерживается BOM.
- Разделитель: запятая.
- Первая строка: заголовок из восьми полей в строго заданном порядке.
- Поддерживаются CRLF, LF, экранирование кавычек, запятые и переносы строк внутри кавычек.
- Максимальный размер импорта: 10 МиБ (10 × 1024 × 1024 байт).

```csv
fullName,isuId,group,dormitoryNumber,roomNumber,moveInDate,isForeign,notes
Иванов Иван Иванович,998871,P3120,1,101,2025-09-01,false,Тестовая запись
Петрова Анна Игоревна,998872,P3120,1,102,2025-09-01,true,"Примечание, с запятой"
```

Перед импортом примера необходимо убедиться, что выбранные ИСУ свободны. ИСУ логически удалённых студентов также считаются занятыми.

| Поле | Ограничения |
| :--- | :--- |
| `fullName` | Непустая строка, до 255 символов |
| `isuId` | Целое шестизначное число |
| `group` | Формат `[A-Z][1-9][1-4][0-9]{2}`, например `P3120` |
| `dormitoryNumber` | Целое число от 1 до 99 |
| `roomNumber` | Целое число от 1 до 9999 |
| `moveInDate` | `YYYY-MM-DD`, дата в прошлом |
| `isForeign` | `true` или `false` |
| `notes` | Необязательный текст до 255 символов |

### 8.1. Импорт

Доступен только `ADMIN` через `/students/csv` или `POST /api/realtime/csv/import`.

Тело запроса — непосредственно CSV (`Content-Type: text/csv; charset=utf-8`), а не multipart-форма. Node.js разбирает файл, проверяет строки и последовательно вызывает `POST /students` Java Backend. Каждая успешная операция проходит обычный бизнес-процесс создания студента с историей и Outbox.

Импорт не является единой транзакцией для всего файла: успешные строки сохраняются даже при ошибке в других строках.

| Ситуация | Результат |
| :--- | :--- |
| Корректная запись со свободным ИСУ | Создание студента |
| Повтор ИСУ внутри CSV | Пропуск, `DUPLICATE_ISU_IN_FILE` |
| ИСУ уже существует в PostgreSQL | Пропуск, `DUPLICATE_ISU` |
| Неправильное количество полей | Ошибка `INVALID_COLUMN_COUNT` |
| Некорректные данные | Ошибка `VALIDATION_ERROR` |
| Неправильный заголовок CSV | Прерывание с ошибкой формата |
| Потеря связи / неопределённый результат запроса | Отметка `UNKNOWN_RESULT`, прерывание без автоматического повторного POST |
| Ошибка авторизации | Прерывание импорта |

Обычный отчёт содержит поля:

```json
{
  "status": "completed",
  "processed": 5,
  "created": 2,
  "skipped": 2,
  "failed": 1,
  "unknown": 0,
  "errors": [
    {"row": 4, "isuId": 998871, "code": "DUPLICATE_ISU_IN_FILE", "message": "ИСУ уже встречался в этом CSV-файле"},
    {"row": 5, "isuId": 987650, "code": "DUPLICATE_ISU", "message": "Студент с таким ИСУ уже существует"},
    {"row": 6, "isuId": 998873, "code": "VALIDATION_ERROR", "message": "Некорректная группа"}
  ]
}
```

Это иллюстративный отчёт: массив `errors` содержит сведения о пропущенных и ошибочных строках, включая номер строки, ИСУ, код и сообщение. Статус `interrupted` означает досрочное завершение. Успешный HTTP-ответ на завершённый импорт не означает, что все строки были созданы.

### 8.2. Экспорт и согласованность

Экспорт доступен `USER` и `ADMIN` через `GET /api/realtime/csv/export`.

Node.js получает данные постранично через Java `QUERY /students` в стабильном порядке по `id` и сериализует их во временный CSV-файл. В выгрузку входят активные студенты.

```mermaid
flowchart TD
    A["GET /students/revision → R1"] --> B["QUERY /students · страницы по 100"]
    B --> C["Потоковая запись временного CSV"]
    C --> D["GET /students/revision → R2"]
    D --> E{"R1 = R2?"}
    E -->|"Да"| F["200 · передача готового файла"]
    E -->|"Нет"| G["409 Conflict · повторить экспорт"]
    F --> H["Удаление временных файлов"]
    G --> H
```

Ревизия `dataset_revision` увеличивается в той же транзакции, что и изменение студента. Если между началом и концом формирования файла ревизия изменилась, экспорт отклоняется до отправки CSV клиенту. Это проверка стабильности набора данных, а не удержание одной PostgreSQL-транзакции на весь экспорт.

Экспорт включает UTF-8 BOM для совместимости с табличными редакторами, CRLF и корректное CSV-экранирование. Временная директория удаляется после завершения или ошибки.

## 9. Frontend и кеширование

SvelteKit выполняет серверную загрузку данных, обрабатывает формы и контролирует переходы между страницами. Основная логика доступа к Java API находится на стороне сервера SvelteKit.

| Маршрут | Назначение |
| :--- | :--- |
| `/login` | Авторизация |
| `/register` | Регистрация |
| `/students` | Список, поиск, фильтры, сортировка и пагинация |
| `/students/[id]` | Карточка студента |
| `/students/new` | Создание (ADMIN) |
| `/students/[id]/edit` | Редактирование (ADMIN) |
| `/students/csv` | Импорт и экспорт с учётом роли |
| `/audit` | Журнал действий (ADMIN) |
| `/profile` | Профиль пользователя |

Маршруты защищаются в `hooks.server.js`. Неавторизованные пользователи перенаправляются на страницу входа; обычным пользователям запрещён доступ к административным маршрутам. Серверные actions и backend дополнительно проверяют права, поэтому скрытие кнопки не является единственным механизмом защиты.

Серверный кеш хранит результаты запросов списка и карточек студентов в памяти SvelteKit. Ключ включает хеш токена пользователя и параметры запроса. TTL составляет 30 секунд, максимальное количество записей — 300. После успешных операций изменения кеш сбрасывается, а при получении Outbox-события Node.js вызывает защищённый внутренний эндпоинт SvelteKit.

На клиенте RxJS объединяет события WebRTC, возврат фокуса на вкладку и периодическое обновление (интервал по умолчанию 2 секунды). `exhaustMap` предотвращает наложение операций обновления списка.

## 10. Безопасность и права доступа

### Роли приложения

| Операция | USER | ADMIN |
| :--- | :---: | :---: |
| Просмотр списка и карточек | Да | Да |
| Поиск, фильтрация, сортировка, пагинация | Да | Да |
| Просмотр собственного профиля | Да | Да |
| Создание и редактирование | Нет | Да |
| Логическое удаление | Нет | Да |
| Восстановление | Нет | Да |
| CSV-экспорт | Да | Да |
| CSV-импорт | Нет | Да |
| Журнал действий | Нет | Да |
| WebRTC-уведомления | Нет | Да |

Java отвечает за регистрацию, JWT, refresh-токены, хеширование паролей и проверку ролей. Node.js не реализует отдельную систему авторизации: он проверяет пользователя через Java `/auth/me`. SvelteKit использует серверные hooks и form actions для контроля доступа к страницам и операциям.

### Ограниченный пользователь PostgreSQL

Для Node.js создаётся отдельная роль `student_events_reader` (имя можно задать в `.env`). Роль не должна совпадать с основным пользователем PostgreSQL.

```mermaid
flowchart LR
    J["Java · основной пользователь БД"] -->|"Работа с данными"| T[("Таблицы PostgreSQL")]
    N["Node.js · student_events_reader"] -->|"SELECT"| V["audit_log · VIEW"]
    V --> H[("students_history")]
    N -->|"Изменение данных через HTTP API"| J
```

| Объект | SELECT | INSERT | UPDATE | DELETE |
| :--- | :---: | :---: | :---: | :---: |
| `audit_log` | Да | Нет | Нет | Нет |
| `students` | Нет | Нет | Нет | Нет |
| `students_history` | Нет | Нет | Нет | Нет |
| `outbox_events` | Нет | Нет | Нет | Нет |
| `dataset_revision` | Нет | Нет | Нет | Нет |
| `users`, `refresh_tokens` | Нет | Нет | Нет | Нет |
| Архивные таблицы миграции | Нет | Нет | Нет | Нет |

Роль настраивается скриптом `backend/db/002-create-student-events-role.sh`, использующим `backend/db/grant_student_events_reader.sql`. SQL отзывает прямые права на таблицы и последовательности схемы `public` и выдаёт `SELECT` на `audit_log`.

Внутренние эндпоинты Java и SvelteKit защищаются `X-Internal-Token`. Nginx не публикует `/internal/` и не маршрутизирует произвольные пути `/api/java/`. Java, Node.js и PostgreSQL не имеют отдельных опубликованных HTTP/SQL-портов для доступа с хоста в текущем Compose; отдельно опубликованы только HTTP-вход Nginx и UDP-порты WebRTC.

> Конфигурация предназначена для локальной учебной эксплуатации. Для публичного развёртывания потребуются HTTPS, корректная настройка cookies и Origin, сетевые ограничения, управление секретами и соответствующая конфигурация WebRTC.

<a id="api"></a>
## 11. API и маршрутизация

Единая точка входа: `http://localhost:3000`.

### Публичный HTTP API

| Метод | Путь | Назначение | Доступ |
| :--- | :--- | :--- | :--- |
| POST | `/api/java/auth/register` | Регистрация | Гость |
| POST | `/api/java/auth/login` | Вход | Гость |
| POST | `/api/java/auth/refresh` | Обновление токенов | Refresh-токен |
| POST | `/api/java/auth/logout` | Выход | Сессия / refresh-токен |
| GET | `/api/java/auth/me` | Текущий пользователь | USER / ADMIN |
| GET | `/api/java/students` | Получение списка | USER / ADMIN |
| QUERY | `/api/java/students` | Фильтрация и пагинация через JSON-запрос | USER / ADMIN |
| GET | `/api/java/students/{id}` | Карточка | USER / ADMIN |
| GET | `/api/java/students/revision` | Ревизия данных | USER / ADMIN |
| POST | `/api/java/students` | Создание | ADMIN |
| PUT | `/api/java/students/{id}` | Полное обновление с `If-Match` | ADMIN |
| PATCH | `/api/java/students/{id}` | Частичное обновление с `If-Match` | ADMIN |
| DELETE | `/api/java/students/{id}` | Логическое удаление | ADMIN |
| POST | `/api/java/students/{id}/restore` | Восстановление | ADMIN |
| GET | `/api/realtime/audit` | Журнал действий | ADMIN |
| POST | `/api/realtime/csv/import` | CSV-импорт | ADMIN |
| GET | `/api/realtime/csv/export` | CSV-экспорт | USER / ADMIN |
| POST | `/api/realtime/webrtc/offer` | WebRTC-сигналинг | ADMIN |
| GET | `/api/realtime/health` | Проверка доступности SQL-журнала | Публичный |

`QUERY` — отдельный HTTP-метод, реализованный Java Backend; он позволяет передавать параметры поиска, фильтрации, сортировки и пагинации в JSON-теле запроса.

Для журнала доступны параметры `page` (с нуля), `size` (от 1 до 100), `type` и `actor`. Пример: `/api/realtime/audit?page=0&size=20&type=STUDENT_UPDATED&actor=admin`.

### Внутренний API

| Сервис | Метод и путь | Назначение |
| :--- | :--- | :--- |
| Java | `GET /web-lab-3/api/internal/events?limit=100` | Получение ожидающих событий |
| Java | `POST /web-lab-3/api/internal/events/{id}/ack` | Подтверждение обработки |
| SvelteKit | `POST /internal/cache/students` | Инвалидация кеша студентов |

Эти запросы выполняются внутри Docker-сети с заголовком `X-Internal-Token`.

### Nginx

| Внешний путь | Внутренний адрес |
| :--- | :--- |
| `/` | `http://frontend:3000` |
| `/api/java/auth/...` и `/api/java/students/...` | `http://backend:8080/web-lab-3/api/...` |
| `/api/realtime/...` | `http://student-events-service:3001/api/realtime/...` |
| `/api/realtime/health` | `http://student-events-service:3001/health` |
| `/internal/...` и другие Java API-префиксы | `404` |

<a id="structure"></a>
## 12. Структура репозитория

```text
itmo-student-management-app/
├── backend/                           # Java Backend
│   ├── db/
│   │   ├── init.sql                   # Итоговая схема новой БД
│   │   ├── 002-create-student-events-role.sh
│   │   ├── grant_student_events_reader.sql
│   │   ├── checks/
│   │       └── soft_delete_integrity.sql
│   │   └── migrations/
│   │       ├── V2__create_outbox_events.sql
│   │       ├── V3__add_student_version.sql
│   │       ├── V4__scd_type_4_history.sql
│   │       ├── V5__append_only_scd4_and_integrity.sql
│   │       └── V6__soft_delete.sql
│   ├── src/main/java/ru/itmo/weblab3/
│   │   ├── dto/
│   │   ├── entity/
│   │   ├── repository/
│   │   ├── resource/
│   │   ├── security/
│   │   └── service/
│   ├── Dockerfile
│   └── pom.xml
├── frontend/                          # SvelteKit
│   ├── src/
│   │   ├── hooks.server.js
│   │   ├── lib/
│   │   │   ├── components/
│   │   │   ├── realtime/
│   │   │   ├── rx/
│   │   │   └── server/
│   │   └── routes/
│   ├── Dockerfile
│   └── package.json
├── realtime/                          # student-events-service
│   ├── src/
│   │   ├── audit/                     # SQL-журнал
│   │   ├── csv/                       # Импорт / экспорт / парсер
│   │   ├── events/                    # Outbox Consumer
│   │   ├── webrtc/                    # Сигналинг и PeerConnection
│   │   ├── api.js                     # Java HTTP API client
│   │   ├── auth.js                    # Проверка пользователя и роли
│   │   ├── db.js                      # Ограниченный PostgreSQL Pool
│   │   ├── http.js
│   │   └── server.js                  # Node.js HTTP server
│   ├── test/
│   ├── Dockerfile
│   ├── package.json
│   └── package-lock.json
├── nginx/
│   └── nginx.conf
├── docs/
│   └── lab6-csv-audit.md              # Дополнительная документация (нуждается в актуализации)
├── .env.example
├── .gitignore
├── compose.yaml
└── README.md
```

<a id="quick-start"></a>
## 13. Быстрый старт

### Требования

- Git.
- Docker Engine / Docker Desktop с Docker Compose v2.
- Современный браузер с поддержкой WebRTC.
- Доступный браузеру IPv4-адрес компьютера, на котором запущен Docker.

Устанавливать Java, Maven, Node.js и PostgreSQL на хост для запуска через Docker не требуется. Node.js версии 22 или выше понадобится для локального запуска автоматических тестов сервиса.

### Шаг 1. Клонирование

```bash
# Актуальная ветка SCD-реализации
git clone --branch lab6-scd https://github.com/YannisBtw/itmo-student-management-app.git
cd itmo-student-management-app
```

### Шаг 2. Переменные окружения

PowerShell:

```powershell
Copy-Item .env.example .env
```

Bash:

```bash
cp .env.example .env
```

Откройте `.env` и задайте собственные пароли и секреты. Не используйте шаблонные значения в реальной эксплуатации и не добавляйте `.env` в Git.

| Переменная | Назначение |
| :--- | :--- |
| `POSTGRES_DB` | Имя основной БД |
| `POSTGRES_USER` | Основной пользователь БД |
| `POSTGRES_PASSWORD` | Пароль основного пользователя |
| `JWT_SECRET` | Секрет подписи JWT, не менее 32 байт для HS256 |
| `JWT_ACCESS_TTL_SECONDS` | Время жизни access-токена; в шаблоне 900 секунд |
| `JWT_REFRESH_TTL_SECONDS` | Время жизни refresh-токена; в шаблоне 604800 секунд |
| `ADMIN_USERNAME` | Имя начального администратора |
| `ADMIN_PASSWORD` | Пароль начального администратора |
| `ADMIN_EMAIL` | Email начального администратора |
| `WEBRTC_HOST_IP` | IPv4 Docker-хоста для ICE-кандидатов |
| `INTERNAL_SERVICE_TOKEN` | Общий секрет внутренних HTTP-запросов |
| `STUDENT_EVENTS_DB_USER` | Отдельная роль чтения журнала, по умолчанию `student_events_reader` в шаблоне |
| `STUDENT_EVENTS_DB_PASSWORD` | Пароль отдельной роли PostgreSQL |

Для генерации независимых случайных секретов можно использовать `openssl rand -hex 32`, если OpenSSL установлен. Не используйте один секрет для разных назначений.

В Windows IPv4-адрес активного сетевого адаптера можно узнать командой `ipconfig`. Выбирайте адрес, доступный браузеру, а не случайный адрес виртуального адаптера или VPN.

### Шаг 3. Запуск новой базы

> Если PostgreSQL-том уже содержит старую структуру, сначала прочитайте [раздел миграций](#migrations). `init.sql` и init-скрипты выполняются автоматически только при первом создании пустого каталога данных PostgreSQL.

```bash
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

Сервисы собираются и запускаются из `compose.yaml`. Для Node.js healthcheck проверяет чтение `audit_log`.

### Шаг 4. Проверка доступности

PowerShell:

```powershell
curl.exe -i http://localhost:3000/api/realtime/health
```

Bash:

```bash
curl -i http://localhost:3000/api/realtime/health
```

Ожидаемый ответ:

```json
{
  "status": "ok",
  "service": "student-events-service"
}
```

Откройте **[http://localhost:3000](http://localhost:3000)** и войдите под администратором, заданным при первоначальной настройке. Для проверки обычной роли зарегистрируйте отдельного пользователя.

### Управление контейнерами

| Команда | Назначение |
| :--- | :--- |
| `docker compose ps` | Статус сервисов |
| `docker compose logs -f backend` | Логи Java |
| `docker compose logs -f student-events-service` | Логи Node.js и Consumer |
| `docker compose logs -f frontend` | Логи SvelteKit |
| `docker compose logs -f nginx` | Логи прокси |
| `docker compose restart student-events-service` | Перезапуск Node.js |
| `docker compose up -d --build --remove-orphans` | Обновление приложения и удаление устаревших контейнеров |
| `docker compose down` | Остановка без удаления именованных томов |

> **Не используйте `docker compose down -v`, если необходимо сохранить данные.** Флаг `-v` удаляет именованные тома, включая `postgres_data` и архивный `audit_data`.

<a id="migrations"></a>
## 14. Миграция существующей базы данных

Для существующей БД старой версии ЛР6 необходимо последовательно перейти от JSONB Outbox к SCD Type 4. Миграции выполняются вручную; в проекте нет автоматического Flyway/Liquibase runner.

| Файл | Назначение |
| :--- | :--- |
| `V2__create_outbox_events.sql` | Старый Outbox; нужен только при переходе со схемы, где он ещё отсутствует |
| `V3__add_student_version.sql` | Добавление версии студента для старой схемы |
| `V4__scd_type_4_history.sql` | Восстановление снимков, архивирование JSONB Outbox, создание новой очереди и VIEW |
| `V5__append_only_scd4_and_integrity.sql` | Append-only история, триггеры, проверка данных, счётчик ревизии и отчёт |
| `V6__soft_delete.sql` | Добавление deleted_at, частичного индекса, заполнение статуса по истории и обновление ограничений согласованности |

**Не запускайте V2–V6 поверх чистой базы, уже инициализированной текущим `init.sql`.**

- Для перехода со старой ЛР6, где V2/V3 уже применены, необходимы V4, V5 и V6.
- Для перехода с предыдущей реализации SCD Type 4, где V4/V5 уже применены, необходима только V6.
- Повторное применение уже выполненных миграций не предусмотрено.

<details>
<summary><b>Пошаговое обновление существующей БД (PowerShell)</b></summary>

### 14.1. Подготовка и резервная копия

До остановки старой версии закройте доступ пользователей (остановите Nginx и frontend), дождитесь обработки старой очереди работающим Consumer. На старой схеме проверьте:

```sql
SELECT COUNT(*) AS pending
FROM outbox_events
WHERE processed_at IS NULL;
```

Результат должен быть равен нулю. Затем остановите Java Backend и старый Node.js, чтобы исключить новые записи. PostgreSQL оставьте работающим для создания дампа.

```powershell
New-Item -ItemType Directory -Force ../lab6-backup
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc -f /tmp/before-scd.dump'
docker compose cp postgres:/tmp/before-scd.dump ../lab6-backup/before-scd.dump
docker compose exec -T postgres pg_restore -l /tmp/before-scd.dump
```

Убедитесь, что дамп существует и читается. При наличии старого JSONL-журнала дополнительно сохраните `/app/data/audit.jsonl` из старого контейнера `realtime` до его удаления.

### 14.2. Запуск PostgreSQL с новыми файлами

Перейдите на текущую версию исходников, настройте новые переменные окружения и убедитесь, что `compose.yaml` содержит bind mounts SQL и shell-скриптов.

```powershell
docker compose down --remove-orphans
docker compose up -d postgres
docker compose ps
docker compose exec postgres ls -l /migrations
```

Дождитесь статуса `healthy`. Именованный том не удаляйте.

### 14.3. Пробная миграция на отдельной БД

```powershell
docker compose cp ../lab6-backup/before-scd.dump postgres:/tmp/before-scd.dump
docker compose exec postgres sh -c 'createdb -U "$POSTGRES_USER" scd_migration_check'
docker compose exec postgres sh -c 'pg_restore --exit-on-error -U "$POSTGRES_USER" -d scd_migration_check /tmp/before-scd.dump'
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d scd_migration_check -f /migrations/V4__scd_type_4_history.sql'
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d scd_migration_check -f /migrations/V5__append_only_scd4_and_integrity.sql'
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d scd_migration_check -f /migrations/V6__soft_delete.sql'
```

Выполняйте команды по одной. База `scd_migration_check` должна быть новой; при ошибке не продолжайте следующую миграцию. Если исходная схема ещё не имеет старых Outbox и версии, сначала проверьте применимость V2/V3 и примените их в соответствующем порядке на копии.

Проверьте количество студентов, структуру `students_history`, содержимое `scd_migration_report` и отсутствие несогласованных версий. V5 проверяет также совпадение бизнес-полей.

### 14.4. Миграция основной БД

Только после успешной проверки копии выполните V4 и V5 на основной БД:

```powershell
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /migrations/V4__scd_type_4_history.sql'
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /migrations/V5__append_only_scd4_and_integrity.sql'
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f /migrations/V6__soft_delete.sql'
```

При необходимости V2/V3 применяются перед V4 только на соответствующей старой схеме, как и в пробном прогоне. Если V4 успешно выполнена, а V5 завершилась ошибкой, остановитесь: V4 уже могла зафиксировать изменения. Не запускайте всю цепочку повторно без анализа состояния БД или восстановления резервной копии.

### 14.5. Создание роли Node.js

На существующей базе init-скрипт необходимо выполнить вручную:

```powershell
docker compose exec -T postgres sh /docker-entrypoint-initdb.d/002-create-student-events-role.sh
```

Если shell-скрипт недоступен из-за монтирования или окончаний строк, исправьте файл и выполните SQL напрямую (переменные должны быть заданы в контейнере):

```powershell
docker compose exec -T postgres sh -c 'psql -X -v ON_ERROR_STOP=1 --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" --set=student_events_db_user="$STUDENT_EVENTS_DB_USER" --set=student_events_db_password="$STUDENT_EVENTS_DB_PASSWORD" --file=/grant_student_events_reader.sql'
```

Проверьте права роли и подключение, затем запустите приложение:

```powershell
docker compose up -d --build --remove-orphans
docker compose ps
```

</details>

### Что происходит со старыми событиями

V4 реконструирует доступные снимки из JSONB старого Outbox для существующих студентов. При отсутствии восстановимого снимка создаётся начальная версия `STUDENT_BASELINED`. Необработанные события переносятся в новую очередь; если такое событие нельзя связать с историей, миграция завершается ошибкой.

События студентов, физически удалённых старой реализацией, не всегда можно связать с новой историей из-за внешнего ключа. Они сохраняются в `outbox_events_legacy`, но не входят в новый `audit_log`. Отчёт `scd_migration_report` фиксирует границу миграции и количество подобных событий. Старый JSONL также следует сохранять отдельно, если необходимо иметь доступ к прежнему аудиту.

Проверка отчёта после миграции:

```sql
SELECT metric, metric_value, details
FROM scd_migration_report
ORDER BY metric;
```

<a id="testing"></a>
## 15. Тестирование

### 15.1. Автоматические тесты Node.js

```bash
cd realtime
npm ci --ignore-scripts
npm test
```

Команда `npm test` запускает встроенный тест-раннер `node --test`. `--ignore-scripts` позволяет установить зависимости для текущих unit-тестов без сборки нативного WebRTC-модуля на хосте. Для запуска полноценного Node.js-сервиса используется Docker, где `npm ci` выполняется штатно.

В текущем наборе **18 unit-тестов**: SQL-репозиторий аудита (на подставном Pool), CSV-парсер, заголовки и валидация, импорт с конфликтами, прерывание при ошибках, согласованный экспорт и очистка временных файлов. Эти тесты не заменяют реальную проверку PostgreSQL и WebRTC.

### 15.2. Подключение к PostgreSQL для интеграционных проверок

```powershell
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Следующие запросы предназначены для учебного окружения. В примерах используется тестовый студент с ID `623`; подставьте ID собственной тестовой записи.

**История версий и очередь:**

```sql
SELECT id, student_id, roomnumber, version, event_type
FROM students_history
WHERE student_id = 623
ORDER BY version;

SELECT * FROM outbox_events;
```

После обработки событий очередь должна опустеть, а исторические записи — сохраниться.

**Запрет изменения исторического снимка:**

```sql
BEGIN;
UPDATE students_history
SET roomnumber = 999
WHERE student_id = 623;
ROLLBACK;
```

Ожидается ошибка `students_history is append-only; UPDATE/DELETE is forbidden`. Аналогично проверяется `DELETE` исторической записи внутри транзакции.

**Контроль согласованности текущего состояния:**

```sql
BEGIN;
UPDATE students SET roomnumber = 999 WHERE id = 623;
SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
```

Установите значение, отличное от текущего. Ожидается ошибка `students/current history mismatch`.

**Обязательность Outbox при создании нового снимка:**

```sql
BEGIN;
UPDATE students SET version = version + 1 WHERE id = 623;

INSERT INTO students_history (
    student_id, fullname, isuid, student_group, dormitorynumber,
    roomnumber, moveindate, isforeign, notes, version, event_type, actor
)
SELECT id, fullname, isuid, student_group, dormitorynumber,
       roomnumber, moveindate, isforeign, notes, version,
       'STUDENT_UPDATED', 'test'
FROM students WHERE id = 623;

SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
```

Ожидается ошибка `outbox event was not created together with students_history id=...`. `ROLLBACK` отменяет изменения; sequence идентификаторов может иметь пропуски после отката, что нормально для PostgreSQL.

**Проверка прав отдельной роли:**

```sql
SELECT relname AS object,
       has_table_privilege('student_events_reader', oid, 'SELECT') AS can_select,
       has_table_privilege('student_events_reader', oid, 'INSERT') AS can_insert,
       has_table_privilege('student_events_reader', oid, 'UPDATE') AS can_update,
       has_table_privilege('student_events_reader', oid, 'DELETE') AS can_delete
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relkind IN ('r', 'v')
ORDER BY relname;
```

В случае стандартного имени роли только для `audit_log` ожидается `can_select = true`; остальные перечисленные права должны быть `false`.

### 15.3. Результаты ручного интеграционного тестирования

На мигрированной локальной базе проверены следующие сценарии:

| Сценарий | Результат |
| :--- | :--- |
| Запуск Compose, healthcheck, автоматические тесты | Успешно (подтверждено при ручном запуске) |
| Создание студента | Успешно: текущая запись и снимок версии 1 |
| Редактирование | Успешно: комната 101 → 202, версия 2 |
| Повторное сохранение без изменений | Количество снимков не увеличилось |
| Логическое удаление | Создан `STUDENT_DELETED`, версия 3 |
| Восстановление | Создан `STUDENT_RESTORED`, версия 4 |
| Конкурентное редактирование | Сохранилась первая правка: комната 303, версия 5 |
| Outbox после обработки | Очередь пуста, история сохранена |
| UPDATE / DELETE истории | Отклонены триггером |
| Изменение текущей записи без истории | Отклонено отложенной проверкой |
| Создание снимка без Outbox | Отклонено отложенной проверкой |
| PostgreSQL GRANT | SELECT только для `audit_log` из проверенных объектов |
| CSV: дубликаты, формат и валидация | Успешная обработка ошибок: 12 строк, 8 пропусков, 4 ошибки |
| WebRTC | Получено уведомление о создании студента |
| Перезапуск контейнеров | Работоспособность приложения подтверждена вручную |

На момент составления документа **не подтверждены отдельно** успешный импорт новых строк через UI, финальная проверка выгрузки CSV и полный сценарий ограничения роли `USER`. Их следует выполнить перед окончательной сдачей. Наличие соответствующих реализаций и unit-тестов не означает, что все интеграционные сценарии уже проверены.

### 15.4. Тестирование Soft Delete

Миграция V6 проверена на отдельной копии PostgreSQL и успешно применена к основной базе данных.

| Проверка | Результат |
|---|---|
| Количество студентов до миграции | 617 |
| Количество студентов после миграции | 617 |
| Нарушения согласованности | 0 |
| Удаление тестового студента ID 623 | Успешно |
| Физическая запись после удаления | Сохранена |
| Версия после удаления | 6 |
| Заполнение deleted_at | Успешно |
| Совпадение deleted_at и created_at | Точное |
| Восстановление студента | Успешно |
| Версия после восстановления | 7 |
| deleted_at после восстановления | NULL |
| Попытка несогласованного изменения deleted_at | Отклонена PostgreSQL |
| Необработанные события Outbox после обработки | 0 |
| Автоматические тесты Node.js | 18/18 |

На момент миграции в исходной базе отсутствовали удалённые студенты. Сценарий заполнения deleted_at для ранее удалённых записей требует отдельной проверки.

Проверка целостности:

```bash
docker compose exec -T postgres sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backend/db/checks/soft_delete_integrity.sql
```

Команда предназначена для Bash. Оба SQL-запроса должны вернуть 0 строк.

## 16. Диагностика

<details>
<summary><b>Node.js не подключается к PostgreSQL: role does not exist</b></summary>

На существующей БД скрипты `/docker-entrypoint-initdb.d` автоматически повторно не выполняются. Проверьте переменные `STUDENT_EVENTS_DB_USER` / `STUDENT_EVENTS_DB_PASSWORD`, примените скрипт создания роли вручную и проверьте `\du` в `psql`.

```powershell
docker compose exec -T postgres sh /docker-entrypoint-initdb.d/002-create-student-events-role.sh
```

</details>

<details>
<summary><b>Shell-скрипт выдаёт set: illegal option или имеет нулевой размер в контейнере</b></summary>

Убедитесь, что `.sh` сохранён в UTF-8 без BOM и с окончаниями строк LF. Windows CRLF может приводить к ошибкам shell. Для Git рекомендуется правило `*.sh text eol=lf` в `.gitattributes` (при необходимости добавьте его).

```powershell
$path = (Resolve-Path "backend/db/002-create-student-events-role.sh").Path
$content = [System.IO.File]::ReadAllText($path).Replace("`r`n", "`n")
[System.IO.File]::WriteAllText($path, $content, [System.Text.UTF8Encoding]::new($false))
```

Если bind mount не обновился, в отсутствие активных операций с БД пересоздайте контейнер PostgreSQL без удаления тома:

```powershell
docker compose up -d --force-recreate --no-deps postgres
```

</details>

<details>
<summary><b>WebRTC не подключается или уведомления не приходят</b></summary>

Проверьте, что пользователь имеет роль `ADMIN`, `WEBRTC_HOST_IP` соответствует доступному адресу Docker-хоста, а UDP-порты `50000–50019` не блокируются брандмауэром или VPN. В браузере проверьте консоль WebRTC, а в Docker — логи `student-events-service`. При `401` необходимо проверить актуальность авторизации.

```bash
docker compose logs --tail=100 student-events-service
```

Если после переименования сервиса остался старый контейнер `realtime`, он может занимать UDP-порты. После сохранения старого журнала и завершения миграции используйте `docker compose up -d --remove-orphans`.

</details>

<details>
<summary><b>После пересоздания сервиса Nginx возвращает 502</b></summary>

Проверьте `docker compose ps` и логи соответствующего backend. После изменения IP контейнера внутри Docker-сети при необходимости перезапустите Nginx:

```bash
docker compose restart nginx
```

</details>

<details>
<summary><b>CSV содержит INVALID_COLUMN_COUNT или DUPLICATE_ISU</b></summary>

Проверьте, что файл сохранён в UTF-8, разделитель — запятая, заголовок содержит восемь полей в нужном порядке, а вся строка не заключена в одну общую пару кавычек. Выберите свободные ИСУ, учитывая логически удалённых студентов. Отчёт импорта содержит причины отказа по каждой проблемной строке.

</details>

## 17. Ограничения и дальнейшее развитие

Текущая версия решает основные задачи лабораторной работы в рамках локального развёртывания. Осознанно не заявляются гарантии, которых нет в реализации:

- WebRTC-уведомления не имеют гарантии доставки отключённым клиентам; постоянная история доступна отдельно.
- Consumer рассчитан на текущую конфигурацию с одним экземпляром Node.js; для нескольких независимых воркеров потребуются дополнительные механизмы конкурентного получения событий.
- `If-Match` применяется к PUT/PATCH; версионирование команд удаления и восстановления может быть усилено.
- В интерфейсе журнала кнопка восстановления отображается у всех исторических событий удаления. Java проверяет текущее состояние; кнопка не восстанавливает выбранный старый снимок.
- Старые записи физически удалённых студентов сохраняются в архиве миграции, но не отображаются в новом представлении аудита.
- Документ `docs/lab6-csv-audit.md` исходной ветки описывает прежний JSONL-подход и требует отдельного обновления; настоящее README описывает текущую SCD-реализацию.

---

<div align="center">

**Student Management App · Web Programming · ITMO University**

Java & Node.js · SvelteKit · PostgreSQL · WebRTC

Учебный проект — лабораторная работа № 6, вариант WebRTC.

</div>
