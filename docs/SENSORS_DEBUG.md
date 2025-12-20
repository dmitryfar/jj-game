# Troubleshooting: Sensors Not Responding

## Problem
Контроллер открыт на телефоне, debug информация отображается, но при наклоне телефона значения Beta/Gamma/Alpha остаются на 0 и не меняются.

## Diagnostic Steps

### 1. Check HTTPS ⚠️ CRITICAL
**iOS и Android требуют HTTPS для доступа к сенсорам!**

В Debug Info смотрите строку:
```
HTTPS: YES ✅  или  NO ❌ (required!)
```

**Если NO:**
- Настройте HTTPS (см. [docs/HTTPS.md](../docs/HTTPS.md))
- Используйте Cloudflare Tunnel (самый простой способ)
- Или mkcert для локальной разработки

### 2. Check Sensor Status

В Debug Info смотрите:
```
Sensor Status: [статус]
Sensors Enabled: YES/NO
Permission: Granted/Not granted
```

**Возможные статусы:**

| Status | Meaning | Action |
|--------|---------|--------|
| "Not started" | Кнопка Enable Sensors не нажата | Нажмите кнопку |
| "Requesting permissions..." | Ожидание ответа пользователя | Нажмите "Allow" в диалоге |
| "Permission denied" | Пользователь отклонил | Перезагрузите страницу и разрешите |
| "Listeners added" | Event listeners установлены | Должны начать работать через 1-2 сек |
| "Orientation OK" | Данные получены! | ✅ Работает |
| "Not supported" | Браузер не поддерживает API | Используйте Safari (iOS) или Chrome (Android) |

### 3. iOS Specific Checks

**Settings → Safari → Motion & Orientation Access**
- Должно быть **ON**
- Если OFF, включите и перезагрузите страницу

**iOS Simulator не работает!**
- Simulator не имеет сенсоров
- Используйте реальное устройство

### 4. Check Browser Console

Откройте консоль браузера на телефоне:

**iOS Safari:**
1. На Mac: Safari → Develop → [Your iPhone] → [Page]
2. Смотрите консоль

**Android Chrome:**
1. На компьютере: chrome://inspect
2. Подключите телефон через USB
3. Смотрите консоль

**Ожидаемые логи:**
```
[Sensors] iOS detected, requesting permission...
[Sensors] Motion permission: granted
[Sensors] Orientation permission: granted
[Sensors] Adding event listeners...
[Sensors] Waiting for sensor data...
[Sensors] Orientation: 45 30 -15
```

**Если видите ошибки:**
- `NotAllowedError` → Разрешение отклонено
- `SecurityError` → Нужен HTTPS
- `NotSupportedError` → API не поддерживается

### 5. Test Manually

После нажатия "Enable Sensors" и разрешения доступа:

1. Наклоните телефон влево → Gamma должна уменьшаться (отрицательные значения)
2. Наклоните вправо → Gamma должна увеличиваться (положительные значения)
3. Наклоните вперед → Beta должна увеличиваться
4. Наклоните назад → Beta должна уменьшаться
5. Поверните вокруг оси Z → Alpha должна меняться

**Если значения НЕ меняются:**
- Event listeners не установлены
- Разрешение не дано
- HTTPS не используется

### 6. Common Solutions

#### "Beta/Gamma/Alpha все 0"
```
✅ Решение: Нажмите "Enable Sensors" → Allow
```

#### "Permission: Not granted"
```
✅ Решение: 
1. Reload page
2. Нажмите "Enable Sensors" снова
3. Выберите "Allow" в диалоге
```

#### "HTTPS: NO ❌"
```
✅ Решение:
# Вариант 1: Cloudflare Tunnel
npm install -g cloudflared
cloudflared tunnel --url http://localhost:3002

# Откройте https://...trycloudflare.com на телефоне

# Вариант 2: mkcert (см. docs/HTTPS.md)
```

#### "Sensor Status: Not supported"
```
✅ Решение: Используйте Safari (iOS) или Chrome (Android)
❌ Не работает: Firefox на iOS, старые версии браузеров
```

### 7. Verify Changes

После исправлений проверьте:

**В консоли должны появиться логи:**
```
[Sensors] Orientation: [числа меняются]
```

**В Debug Info:**
```
Sensor Status: Orientation OK  (или Motion OK)
Beta: [меняется при наклоне]
Gamma: [меняется при наклоне]
```

**В игре на ноутбуке:**
```
Stick X: [меняется от -1.0 до 1.0]
```

## Updated Code

Код контроллера обновлен:

✅ Добавлены useCallback для event handlers
✅ Добавлен cleanup для event listeners
✅ Улучшена диагностика (Sensor Status)
✅ Добавлены console.log для отладки
✅ Проверка наличия DeviceMotionEvent
✅ Отдельный запрос разрешений для orientation

**Перезагрузите страницу контроллера на телефоне!**

## Still Not Working?

### Last Resort Checklist

- [ ] HTTPS включен (обязательно!)
- [ ] Нажали "Enable Sensors"
- [ ] Разрешили доступ в диалоге
- [ ] Используете Safari (iOS) или Chrome (Android)
- [ ] Не симулятор (реальное устройство)
- [ ] Settings → Safari → Motion & Orientation Access ON (iOS)
- [ ] Перезагрузили страницу после изменений
- [ ] Консоль показывает "Orientation OK"

### Try This
```javascript
// Откройте консоль на телефоне и выполните:
window.addEventListener('deviceorientation', (e) => {
  console.log('RAW:', e.alpha, e.beta, e.gamma);
});

// Наклоните телефон - должны увидеть числа
```

**Если даже это не работает** → браузер/устройство не поддерживает API или нет HTTPS.

---

## Success Indicators ✅

Когда всё работает правильно:

1. **Sensor Status: Orientation OK** (зеленый текст)
2. Beta/Gamma меняются при наклоне (-90 до 90)
3. Stick X меняется от -1.0 до 1.0
4. В игре персонаж двигается при наклоне телефона

---

**После исправлений перезагрузите страницу контроллера!**
