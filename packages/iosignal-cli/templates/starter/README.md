# io-server 시작용 폴더

io-server의 내장 장치 페이지(`--web`)와 직접 만든 페이지(`--site`)를 바로 시험해 볼 수 있는 폴더입니다. `io-init`이 만들었고, 마음대로 고쳐 쓰면 됩니다.

```sh
npm install
npm start
```

`http://localhost:7777/site/`를 엽니다(포트는 `io-init --port`로 정한 값). 자세한 것은 아래 [실행](#실행)에 있습니다.

```
./
└─ www/                      --site 로 제공 (/site/)
   ├─ index.html             장치 패널 전체: <iosignal-devices>
   ├─ room.html, room.js     분류 하나(category="거실")와 장치 카드 하나씩(<iosignal-device-card cid>)
   ├─ signals.html, .js      컴포넌트 없이 /lib/io.js 로 찾기·명령 보내기
   └─ style.css
```

페이지에 나오는 장치는 이 서버에 붙은 장치입니다: `--demo`가 서버 안에서 띄우는 데모 장치 셋(전등, 4구 스위치, 온습도), 아두이노 보드(아래), 같은 서버에 붙은 다른 앱이나 프로그램의 장치. 데모 장치가 필요 없으면 `package.json`의 `start`에서 `--demo`를 지웁니다.

## 실행

`npm start`는 `package.json`의 다음 명령을 실행합니다. 이 폴더의 `node_modules`에 설치된 iosignal-cli를 쓰므로 전역 설치가 필요 없습니다.

```sh
io-server -l 7777 -L 55488 --web --site ./www --dashboard --demo
```

| 스크립트 | 하는 일 |
|---|---|
| `npm start` | 서버와 페이지를 함께 띄움 |

| 주소 | 내용 |
|---|---|
| `http://localhost:7777/` | 내장 장치 제어 페이지 |
| `http://localhost:7777/site/` | 이 폴더의 `www/` |
| `http://localhost:7777/dashboard` | 서버 상태 |

**아두이노 보드:** `-L 55488`은 아두이노가 쓰는 CongSocket(TCP) 포트입니다(IOSignal Arduino의 기본 포트). 스케치나 보드 설정(https://arduino.iosignal.net/wifi/)의 서버를 이 컴퓨터 주소(`npx ioip`로 확인)로, 포트를 55488로 두면 보드가 이 서버에 붙고 페이지에 장치로 나옵니다. 포트를 바꾸거나 닫으려면 `package.json`의 `-L` 값을 고치거나 지웁니다.

같은 LAN의 휴대폰에서는 `localhost` 대신 `ioip`로 나온 주소를 씁니다. `/site/`를 첫 화면으로 하려면 `--home site`를 더합니다.

## 고쳐 쓰기

- **페이지:** `www/`의 HTML은 서버가 주는 `/components/`, `/shared/`, `/types/`, `/lib/io.js`를 불러 씁니다. 다른 주소의 서버에 붙이려면 `<iosignal-devices url="ws://host:7777/ws" types="http://host:7777/types/">`처럼 적습니다.
  - 회원 전용 서버(`-M`)라면 `<iosignal-devices login>`을 씁니다.
  - 다른 사이트에서 이 서버의 파일을 불러가려면 서버에 `--cors`를 줍니다.
