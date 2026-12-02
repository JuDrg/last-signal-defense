# 라스트 시그널 | Last Signal

커맨드 센터를 중심으로 외계 벌레의 공세를 막는 오리지널 3D 타워 디펜스. Python과 Panda3D로 만든 Windows 데스크톱 버전과 기존 브라우저 프로토타입이 들어 있습니다.

## Windows 앱

Windows 10/11 x64에서 실행하는 Python + Panda3D 버전입니다. GitHub Actions의
**Windows desktop build**에서 성공한 실행을 열고 **LastSignal-Windows-x64**
아티팩트를 내려받아 압축을 풉니다. 폴더 안의 `LastSignal.exe`를 실행하세요.
함께 들어 있는 DLL은 실행 파일과 같은 폴더에 둡니다.

Python 3.12 x64가 설치되어 있다면 소스에서 직접 실행하거나 패키징할 수 있습니다.
PowerShell에서 저장소 루트를 기준으로 실행하세요.

```powershell
cd desktop
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt setuptools wheel
.\.venv\Scripts\python.exe main.py
```

실행 파일을 직접 빌드하려면 `.\.venv\Scripts\python.exe setup.py build_apps`를
실행하세요. 결과는 `desktop/build/win_amd64/`에 생성됩니다.

### 브라우저 프로토타입

기존 Three.js 버전은 저장소 루트에서 `npm ci`, `npm run dev`로 실행할 수 있습니다.
`npm run build`는 정적 배포용 `dist/`를 생성합니다.

## 플레이

| 챕터 | 임무 | 승리 조건 |
| --- | --- | --- |
| 1. 잔광 전초기지 | 건물 보호 | 두 번의 야간 공세를 막고 탈출선 도착까지 생존 |
| 2. 침수된 광맥 | 광물 채취 | 광물 420을 동시에 보유 |
| 3. 검은 첨탑 | 샘플 채취 | 탐사 로버로 샘플 3개를 회수하고 커맨드 센터로 복귀 |

아침에는 포탑 건설과 일꾼 생산이 가능합니다. 밤 시작 버튼으로 남은 준비 시간을 건너뛸 수 있습니다. 적은 사방에서 접근하며, 빠른 개체와 원거리 산성탄 개체, 장갑 개체 및 보스가 등장합니다.

- **1 / 2**로 포탑을 선택한 뒤 전장의 타일을 클릭해 건설합니다.
- **3**으로 일꾼을 생산합니다. 일꾼은 자동 채취하며 밤에는 수입이 줄어듭니다.
- **4**로 탐사 로버를 선택한 뒤 이동할 타일을 클릭합니다.
- **V**로 사선, 탑다운, 측면 시점을 순환합니다.
- 수풀은 근거리 밖의 탐지를 막고, 늪지는 이동 속도를 48% 줄입니다.
- 고지에서 저지대를 쏘면 100%, 저지대에서 고지를 쏘면 80% 적중합니다.

## 구조

`desktop/main.py`는 3D 전장·HUD·입력을, `desktop/rules.py`는 전투와 임무를 담당합니다.

`src/simulation.js`는 임무와 전투 상태, `src/scene.js`는 3D 전장과 타일 선택, `src/main.js`는 HUD와 입력을 담당합니다.
