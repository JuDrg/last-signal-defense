"""Simulation shared by the desktop game and headless checks."""
from dataclasses import dataclass, field
from math import hypot
from random import random, uniform

SIZE = 17
BASE = (8, 8)
MISSIONS = (
    ("잔광 전초기지", "맑음", "이틀 밤 동안 커맨드 센터를 지켜 탈출선을 기다리세요."),
    ("침수된 광맥", "산성 안개", "일꾼을 생산하고 광물 420을 비축하세요."),
    ("검은 첨탑", "먼지 폭풍", "탐사 로버로 샘플 3개를 회수한 뒤 기지로 복귀하세요."),
)
TOWERS = {"gun": (45, 4.6, 13, .55), "pulse": (85, 5.2, 33, 1.25)}
BREEDS = {
    "drone": (32, 1.55, 7, 0, (1, .40, .22)),
    "runner": (23, 2.65, 6, 0, (1, .72, .21)),
    "spitter": (48, 1.18, 10, 3.2, (.67, .49, 1)),
    "armored": (95, .95, 13, 0, (.30, .85, .42)),
    "boss": (415, .75, 28, 2.2, (1, .19, .55)),
}


def distance(a, b):
    return hypot(a[0] - b[0], a[1] - b[1])


def terrain(chapter, x, y):
    if distance((x, y), BASE) < 2.3:
        return "plain"
    if chapter and ((x-5)**2+(y-10)**2 < 8 or (x-12)**2+(y-7)**2 < 5):
        return "swamp"
    if (x-4)**2+(y-4)**2 < (12 if chapter == 2 else 4) or (x-12)**2+(y-12)**2 < (15 if chapter == 2 else 5):
        return "hill"
    if (x-5)**2+(y-12)**2 < 5 or (x-11)**2+(y-3)**2 < 5 or (x-14)**2+(y-10)**2 < 3:
        return "brush"
    return "plain"


def surface(chapter, point):
    return terrain(chapter, *(int(v + .5) for v in point))


def height(chapter, point):
    return .85 if surface(chapter, point) == "hill" else 0


def hit_chance(chapter, source, target):
    return .8 if height(chapter, source) < height(chapter, target) else 1


@dataclass
class Unit:
    position: tuple
    hp: float
    kind: str
    cooldown: float = 0


@dataclass
class Shot:
    source: tuple
    target: tuple
    color: tuple
    remaining: float = .17


@dataclass
class Game:
    chapter: int = 0
    hp: int = 500
    minerals: int = 145
    workers: int = 2
    day: int = 1
    night: bool = False
    time: float = 45
    queue: int = 0
    spawn_clock: float = 0
    income: float = 0
    kills: int = 0
    result: str = ""
    towers: list = field(default_factory=list)
    enemies: list = field(default_factory=list)
    shots: list = field(default_factory=list)
    rover: Unit = field(default_factory=lambda: Unit((8, 9), 100, "rover"))
    destination: tuple | None = None
    samples: set = field(init=False)

    def __post_init__(self):
        self.samples = {(3, 4), (13, 5), (12, 13)} if self.chapter == 2 else set()

    @property
    def preparing(self):
        return not self.night and not self.result

    def build(self, kind, point):
        cost = TOWERS[kind][0]
        if (not self.preparing or self.minerals < cost or not all(1 <= v < SIZE-1 for v in point)
                or distance(point, BASE) < 1.8 or point in self.samples
                or any(t.position == point for t in self.towers) or surface(self.chapter, point) == "swamp"):
            return False
        self.minerals -= cost
        self.towers.append(Unit(point, 1, kind))
        return True

    def recruit(self):
        if not self.preparing or self.minerals < 35 or self.workers >= 8:
            return False
        self.workers += 1
        self.minerals -= 35
        return True

    def drive(self, point):
        if self.chapter == 2 and not self.result and self.rover.hp and all(0 <= v < SIZE for v in point):
            self.destination = point
            return True
        return False

    def start_night(self):
        if self.preparing:
            self.night = True
            self.queue = 8 + self.day*3 + self.chapter*4
            self.spawn_clock = 0

    def _spawn(self):
        index = self.queue
        self.queue -= 1
        if index == 1 and (self.day >= 2 or self.chapter == 2):
            kind = "boss"
        elif self.chapter and index % 5 == 0:
            kind = "armored"
        elif self.chapter and index % 3 == 0:
            kind = "spitter"
        else:
            kind = "runner" if index % 2 == 0 else "drone"
        offset = uniform(2, 14)
        edge = ((offset, 0), (16, offset), (offset, 16), (0, offset))[(index+self.day)%4]
        self.enemies.append(Unit(edge, BREEDS[kind][0]*(1+self.chapter*.13), kind))

    def _move(self, unit, target, speed, dt):
        gap = distance(unit.position, target)
        if not gap:
            return
        if surface(self.chapter, unit.position) == "swamp":
            speed *= .52
        ratio = min(1, speed*dt/gap)
        unit.position = tuple(a+(b-a)*ratio for a, b in zip(unit.position, target))

    def _visible(self, source, target, reveal):
        return surface(self.chapter, target) != "brush" or distance(source, target) < reveal

    def _attack(self, source, target, color):
        hit = random() < hit_chance(self.chapter, source, target)
        endpoint = target if hit else (target[0]+.5, target[1])
        self.shots.append(Shot(source, endpoint, color))
        return hit

    def _tower_fire(self, tower, dt):
        tower.cooldown -= dt
        if tower.cooldown > 0:
            return
        _, reach, damage, interval = TOWERS[tower.kind]
        candidates = [enemy for enemy in self.enemies if enemy.hp > 0
                      and distance(tower.position, enemy.position) < reach
                      and self._visible(tower.position, enemy.position, 1.65)]
        if not candidates:
            return
        target = min(candidates, key=lambda enemy: distance(tower.position, enemy.position))
        tower.cooldown = interval
        color = (.45, 1, .72) if tower.kind == "gun" else (.54, .73, 1)
        if not self._attack(tower.position, target.position, color):
            return
        target.hp -= damage * (.6 if target.kind == "armored" and tower.kind == "gun" else 1)
        if tower.kind == "pulse":
            for other in candidates:
                if other is not target and distance(other.position, target.position) < 1.1:
                    if self._attack(tower.position, other.position, color):
                        other.hp -= 12

    def _enemy_attack(self, enemy, dt):
        _, speed, damage, reach, color = BREEDS[enemy.kind]
        rover = self.rover
        chase = (self.chapter == 2 and rover.hp > 0 and distance(enemy.position, rover.position) < 3.8
                 and self._visible(enemy.position, rover.position, 1.15))
        target = rover.position if chase else BASE
        enemy.cooldown -= dt
        if distance(enemy.position, target) > (reach or (.6 if chase else 1.45)):
            self._move(enemy, target, speed, dt)
        elif enemy.cooldown <= 0:
            enemy.cooldown = .85
            if self._attack(enemy.position, target, color):
                if chase:
                    rover.hp = max(0, rover.hp-damage)
                else:
                    self.hp = max(0, self.hp-damage)

    def tick(self, dt):
        if self.result:
            return
        for shot in self.shots:
            shot.remaining -= dt
        self.shots = [shot for shot in self.shots if shot.remaining > 0]
        self.income += dt
        if self.income >= 3:
            self.income -= 3
            self.minerals += self.workers * (2 if self.night else 4)
        if self.destination is not None and self.rover.hp:
            self._move(self.rover, self.destination, 2.6, dt)
            if distance(self.rover.position, self.destination) < .05:
                self.destination = None
            self.samples = {p for p in self.samples if distance(self.rover.position, p) >= .62}
        if not self.night:
            self.time -= dt
            if self.time <= 0:
                self.start_night()
        else:
            self.spawn_clock -= dt
            if self.queue and self.spawn_clock <= 0:
                self._spawn()
                self.spawn_clock = max(.52, 1.3-self.chapter*.19-self.day*.05)
            for tower in self.towers:
                self._tower_fire(tower, dt)
            survivors = []
            for enemy in self.enemies:
                if enemy.hp > 0:
                    self._enemy_attack(enemy, dt)
                    survivors.append(enemy)
                else:
                    self.kills += 1
                    self.minerals += 35 if enemy.kind == "boss" else 4
            self.enemies = survivors
            if not self.queue and not self.enemies:
                if self.chapter == 0 and self.day == 2:
                    self.result = "win"
                else:
                    self.day += 1
                    self.night = False
                    self.time = 45
                    self.minerals += 35
        if self.chapter == 1 and self.minerals >= 420:
            self.result = "win"
        if self.chapter == 2 and not self.samples and distance(self.rover.position, BASE) < .8:
            self.result = "win"
        if not self.hp or (self.chapter == 2 and not self.rover.hp):
            self.result = "loss"
