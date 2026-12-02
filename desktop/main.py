"""Native Panda3D entry point for Last Signal."""
import os
from math import atan2, ceil, degrees, sin
from pathlib import Path

from direct.gui.DirectGui import DirectButton, DirectFrame, DirectLabel, DGG
from direct.showbase.ShowBase import ShowBase
from panda3d.core import (
    AmbientLight, ClockObject, DirectionalLight, Filename, LineSegs, NodePath, OrthographicLens, Point2,
    Point3, TextNode, Vec4, loadPrcFileData,
)

from geometry import make_models
from rules import BASE, BREEDS, MISSIONS, SIZE, TOWERS, Game, height, terrain

loadPrcFileData("", "window-title Last Signal\nwin-size 1280 800\nsync-video true\nshow-frame-rate-meter false\naudio-library-name null")

MINT = (.55, .96, .73, 1)
WHITE = (.91, .96, .94, 1)
MUTED = (.68, .76, .75, 1)
PANEL = (.06, .10, .12, .96)
TILE = {"plain": (.46, .34, .26), "hill": (.70, .49, .32),
        "swamp": (.24, .43, .41), "brush": (.33, .44, .29)}
VIEWS = ((13, -15, 16), (0, -.001, 24), (-14, -14, 10))
VIEW_NAMES = ("사선", "탑다운", "측면")
VIEW_EN = ("Isometric", "Overhead", "Low angle")
MISSION_EN = (
    ("Afterglow Outpost", "Clear two night waves to reach evacuation.", "Clear"),
    ("Flooded Veins", "Recruit workers and stockpile 420 minerals.", "Acid fog"),
    ("Black Spire", "Recover three samples with the rover and return to base.", "Dust storm"),
)


class LastSignal(ShowBase):
    def __init__(self, window_type=None):
        super().__init__(windowType=window_type)
        self.disableMouse()
        self.mode = 0
        self.selection = None
        self.paused = False
        self.message = ""
        self.message_time = 0
        self.font = None
        for font_path in (
            Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/malgun.ttf",
            Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"),
        ):
            if font_path.is_file():
                self.font = self.loader.loadFont(Filename.fromOsSpecific(str(font_path)).getFullpath())
                break
        self.korean = self.font is not None
        if self.font:
            self.font.setPixelsPerUnit(56)

        lens = OrthographicLens()
        lens.setNearFar(.1, 120)
        self.cam.node().setLens(lens)
        self.lens = lens
        self.aim()

        self.ambient = AmbientLight("sky")
        self.render.setLight(self.render.attachNewNode(self.ambient))
        self.sun = DirectionalLight("sun")
        sunlight = self.render.attachNewNode(self.sun)
        sunlight.setHpr(-35, -49, 0)
        self.render.setLight(sunlight)
        self.models = {key: NodePath(model) for key, model in make_models().items()}
        self.board = self.render.attachNewNode("terrain")
        self.actors = self.render.attachNewNode("actors")
        self.effects = self.render.attachNewNode("effects")
        self.cursor = self.part(self.render, "box", MINT[:3], (0, 0, 0), (.96, .96, .035))
        self.cursor.setLightOff()
        self.cursor.hide()
        self.nodes = {}
        self._make_hud()

        self.accept("window-event", self.resize)
        self.accept("mouse1-up", self.click)
        self.accept("1", self.command, ["gun"])
        self.accept("2", self.command, ["pulse"])
        self.accept("3", self.command, ["worker"])
        self.accept("4", self.command, ["rover"])
        self.accept("v", self.command, ["camera"])
        self.accept("space", self.command, ["night"])
        self.accept("escape", self.escape)
        self.load_chapter(0)
        self.resize(self.win)
        self.taskMgr.add(self.frame, "game loop")

    def tr(self, korean, english):
        return korean if self.korean else english

    def part(self, parent, geometry, color, pos, scale):
        node = self.models[geometry].copyTo(parent)
        node.setPos(*pos)
        node.setScale(*scale)
        node.setColor(*color, 1)
        return node

    def aim(self):
        x, y, z = VIEWS[self.mode]
        self.camera.setPos(BASE[0]+x, BASE[1]+y, z)
        self.camera.lookAt(*BASE, 0)

    def resize(self, window):
        if window != self.win:
            return
        width, screen_height = window.getXSize(), window.getYSize()
        if not width or not screen_height:
            return
        scale = min(width/1050, screen_height/680)
        aspect = width / screen_height
        view_height = max(22, 22/aspect)
        self.lens.setFilmSize(view_height*aspect, view_height)
        self.hud.setScale(scale, 1, scale)
        self.header.setPos(width/(2*scale), 0, -20)
        self.hud_width = width/scale
        self.hud_height = screen_height/scale
        self.toolbar.setPos(self.hud_width/2, 0, -self.hud_height+66)
        self.notice_label.setPos(self.hud_width/2, 0, -self.hud_height+111)
        self.modal.setPos(self.hud_width/2, 0, -self.hud_height/2)

    def label(self, parent, pos, size, color=WHITE, align=TextNode.ALeft):
        options = {"text_font": self.font} if self.font else {}
        return DirectLabel(parent=parent, pos=pos, text="", text_fg=color, text_align=align,
                           text_scale=size, frameColor=(0, 0, 0, 0), **options)

    def button(self, parent, label, x, action, width=150, z=0):
        options = {"text_font": self.font} if self.font else {}
        return DirectButton(parent=parent, pos=(x, 0, z), text=label, text_scale=16,
                            text_pos=(0, -5), text_fg=WHITE, relief=DGG.FLAT,
                            frameSize=(-width/2, width/2, -19, 19),
                            frameColor=(.13, .22, .23, 1), command=action, **options)

    def _make_hud(self):
        self.hud = self.pixel2d.attachNewNode("interface")
        self.header = DirectFrame(parent=self.hud, frameColor=PANEL, frameSize=(-505, 505, -72, 0))
        self.status = self.label(self.header, (-485, 0, -30), 21)
        self.mission = self.label(self.header, (-485, 0, -56), 16, MINT)
        self.toolbar = self.hud.attachNewNode("toolbar")
        self.notice_label = self.label(self.hud, (0, 0, 0), 16, MINT, TextNode.ACenter)
        self.buttons = {}
        controls = (
            ("gun", "1 연사 포탑 · 45", "1 Gun · 45"),
            ("pulse", "2 충격 포탑 · 85", "2 Pulse · 85"),
            ("worker", "3 일꾼 생산 · 35", "3 Worker · 35"),
            ("rover", "4 탐사 로버", "4 Rover"),
            ("camera", "V 시점", "V View"),
            ("night", "밤 시작", "Start night"),
            ("pause", "일시 정지", "Pause"),
        )
        for index, (key, ko, en) in enumerate(controls):
            self.buttons[key] = self.button(self.toolbar, self.tr(ko, en), (index-3)*142,
                                            lambda k=key: self.command(k), 135)
        self.modal = DirectFrame(parent=self.hud, frameColor=PANEL, frameSize=(-256, 256, -124, 112), sortOrder=20)
        self.modal_title = self.label(self.modal, (0, 0, 59), 27, MINT, TextNode.ACenter)
        self.modal_text = self.label(self.modal, (0, 0, 15), 16, WHITE, TextNode.ACenter)
        self.modal_main = self.button(self.modal, "", -112, self.modal_action, 200, -69)
        self.modal_retry = self.button(self.modal, self.tr("임무 다시 시작", "Restart mission"), 112,
                                       lambda: self.load_chapter(self.game.chapter), 200, -69)
        self.modal.hide()

    def load_chapter(self, chapter):
        self.game = Game(chapter)
        self.paused = False
        self.selection = None
        self.message_time = 0
        self.modal.hide()
        for root in (self.board, self.actors, self.effects):
            for child in root.getChildren():
                child.removeNode()
        self.nodes.clear()
        for x in range(SIZE):
            for y in range(SIZE):
                kind = terrain(chapter, x, y)
                shade = .88+((x*29+y*43+x*y*7)%17)*.012
                top = height(chapter, (x, y))
                self.part(self.board, "box", tuple(channel*shade for channel in TILE[kind]),
                          (x, y, (top-.44)/2), (.986, .986, top+.44))
                if kind == "brush":
                    for i in range(3):
                        self.part(self.board, "sphere", (.27+i*.055, .43+i*.055, .23),
                                  (x+(i-1)*.27, y+sin(i*3)*.25, .20), (.4, .46, .49))
        self.part(self.board, "box", (.23, .21, .19), (8, 8, -.62), (17.5, 17.5, .32))
        for x, y in ((2, 7), (4, 14), (14, 3)):
            for i in range(4):
                crystal = self.part(self.board, "box", (.22, .73+i*.05, .53),
                                    (x+i*.16-.25, y+i*.10, .2), (.15, .16, .37+i*.08))
                crystal.setR(21-i*9)
        self.make_base()
        self.refresh()

    def make_base(self):
        base = self.board.attachNewNode("command center")
        base.setPos(*BASE, 0)
        for color, pos, scale in (
            ((.25,.34,.34), (0,0,.08), (2.65,2.52,.15)),
            ((.38,.48,.48), (0,0,.59), (1.9,1.7,.91)),
            ((.60,.70,.63), (0,0,1.08), (1.83,1.65,.17)),
            ((.19,.26,.29), (0,-.86,.35), (.70,.14,.56)),
            (MINT[:3], (0,-.95,.73), (.72,.045,.10)),
            ((.30,.33,.36), (.54,.43,1.51), (.11,.11,.72)),
            (MINT[:3], (.54,.43,1.89), (.15,.15,.14)),
        ):
            self.part(base, "box", color, pos, scale)

    def model_for(self, kind):
        root = self.actors.attachNewNode(kind)
        if kind in TOWERS:
            self.part(root, "box", (.27,.33,.34), (0,0,.12), (.73,.73,.24))
            self.part(root, "box", (.45,.52,.52), (0,0,.38), (.50,.48,.33))
            self.part(root, "box", (.55,.91,.77) if kind=="gun" else (.58,.70,1), (0,0,.58), (.36,.37,.10))
            self.part(root, "box", (.19,.24,.25), (0,-.27,.43), (.15,.63,.14))
        elif kind == "sample":
            sample = self.part(root, "box", (.80,.56,1), (0,0,.39), (.29,.29,.49))
            sample.setR(35)
            sample.setLightOff()
        elif kind == "rover":
            self.part(root, "box", (.72,.64,.42), (0,0,.28), (.55,.68,.36))
            self.part(root, "box", MINT[:3], (0,-.34,.32), (.35,.045,.09))
            for side in (-1,1):
                self.part(root, "box", (.14,.18,.20), (side*.34,0,.16), (.18,.77,.24))
        else:
            color = BREEDS[kind][4]
            self.part(root, "sphere", color, (0,.11,.35), (.68,.87,.53))
            self.part(root, "sphere", (.25,.15,.18), (0,-.35,.25), (.44,.49,.40))
            for side in (-1,1):
                self.part(root, "sphere", color, (side*.12,-.54,.31), (.11,.12,.10))
                for index in range(3):
                    leg = self.part(root, "box", (.26,.15,.15), (side*.34,index*.23-.24,.14), (.50,.10,.09))
                    leg.setH(side*(28-index*24))
                    leg.setP(side*19)
            root.setScale(1.8 if kind=="boss" else 1.16 if kind=="armored" else .83)
        return root

    def draw(self):
        game = self.game
        live = [(id(u), u.kind, u.position) for u in game.towers+game.enemies]
        live.extend((p, "sample", p) for p in game.samples)
        if game.chapter == 2 and game.rover.hp:
            live.append(("rover", "rover", game.rover.position))
        for key, kind, pos in live:
            if key not in self.nodes:
                self.nodes[key] = self.model_for(kind)
            node = self.nodes[key]
            node.setPos(*pos, height(game.chapter, pos))
            target = BASE if kind in BREEDS else game.destination if kind == "rover" else None
            if target is not None:
                node.setH(degrees(atan2(target[0]-pos[0], pos[1]-target[1])))
        active = {key for key, _, _ in live}
        for key in self.nodes.keys()-active:
            self.nodes.pop(key).removeNode()
        for child in self.effects.getChildren():
            child.removeNode()
        if game.shots:
            lines = LineSegs()
            lines.setThickness(2)
            for shot in game.shots:
                lines.setColor(*shot.color, 1)
                lines.moveTo(*shot.source, height(game.chapter, shot.source)+.48)
                lines.drawTo(*shot.target, height(game.chapter, shot.target)+.3)
            self.effects.attachNewNode(lines.create())
        if game.night:
            self.setBackgroundColor(.045,.075,.13)
            self.ambient.setColor(Vec4(.47,.55,.77,1))
            self.sun.setColor(Vec4(.31,.39,.63,1))
        else:
            self.setBackgroundColor(.16,.126,.112)
            self.ambient.setColor(Vec4(.62,.61,.56,1))
            self.sun.setColor(Vec4(.93,.77,.60,1))

    def refresh(self):
        game = self.game
        name, weather, briefing = MISSIONS[game.chapter]
        name_en, briefing_en, weather_en = MISSION_EN[game.chapter]
        if game.night:
            count = game.queue+len(game.enemies)
            phase = self.tr(f"밤 · 적 {count}", f"Night · {count} hostiles")
        else:
            seconds = ceil(max(0, game.time))
            phase = self.tr(f"아침 · {seconds}초", f"Morning · {seconds}s")
        units = self.tr(f"기지 {game.hp}/500    광물 {game.minerals}    일꾼 {game.workers}/8",
                        f"Base {game.hp}/500    Minerals {game.minerals}    Workers {game.workers}/8")
        day = self.tr(f"{game.day}일차", f"Day {game.day}")
        self.status["text"] = f"CH. 0{game.chapter+1}   {self.tr(name, name_en)}    |    {self.tr(weather, weather_en)}    |    {units}    |    {day}   {phase}"
        if game.chapter == 0:
            progress = self.tr(f"탈출까지 {3-game.day}일", f"{3-game.day} days to evacuation")
        elif game.chapter == 1:
            progress = self.tr(f"광물 {game.minerals}/420", f"Minerals {game.minerals}/420")
        else:
            progress = self.tr(f"샘플 {3-len(game.samples)}/3", f"Samples {3-len(game.samples)}/3")
        self.mission["text"] = f"{self.tr(briefing, briefing_en)}   |   {progress}"
        can_act = not self.paused and not game.result
        self.buttons["rover"].show() if game.chapter == 2 else self.buttons["rover"].hide()
        self.buttons["rover"]["text"] = self.tr(f"4 로버 · {game.rover.hp}", f"4 Rover · {game.rover.hp}")
        self.buttons["camera"]["text"] = f"V {self.tr(VIEW_NAMES[self.mode], VIEW_EN[self.mode])}"
        enabled = {"gun": game.preparing and game.minerals>=45, "pulse": game.preparing and game.minerals>=85,
                   "worker": game.preparing and game.minerals>=35 and game.workers<8,
                   "rover": bool(game.rover.hp), "camera": True, "night": game.preparing, "pause": True}
        if self.selection and not enabled[self.selection]:
            self.selection = None
        for key, button in self.buttons.items():
            button["state"] = DGG.NORMAL if can_act and enabled[key] else DGG.DISABLED
            button["frameColor"] = (.21,.44,.35,1) if self.selection==key else (.13,.22,.23,1)
        if self.message_time > 0:
            hint = self.message
        elif self.selection == "rover":
            hint = self.tr("이동할 타일을 클릭하세요. 보라색 표식은 샘플입니다.", "Click a tile to move. Purple markers are samples.")
        elif self.selection:
            hint = self.tr("포탑을 건설할 타일을 클릭하세요.", "Click a tile to build your turret.")
        else:
            hint = self.tr("고지 ■  수풀 ■  늪지 ■   |   내리막 사격 100% · 오르막 사격 80%",
                           "High ground · Brush · Swamp   |   Downhill fire 100% · Uphill fire 80%")
        self.notice_label["text"] = hint

    def tile_under_mouse(self):
        if self.mouseWatcherNode is None or not self.mouseWatcherNode.hasMouse():
            return None
        mouse = self.mouseWatcherNode.getMouse()
        x = (mouse.x+1)/2*self.hud_width
        y = (1-mouse.y)/2*self.hud_height
        if y<98 or (y>self.hud_height-97 and abs(x-self.hud_width/2)<510):
            return None
        near, far = Point3(), Point3()
        if not self.lens.extrude(Point2(mouse), near, far):
            return None
        a = self.render.getRelativePoint(self.cam, near)
        b = self.render.getRelativePoint(self.cam, far)
        if abs(b.z-a.z)<.0001:
            return None
        for top in (.85, 0):
            hit = a+(b-a)*((top-a.z)/(b.z-a.z))
            tile = (int(hit.x+.5), int(hit.y+.5))
            if (-.5 <= hit.x < SIZE-.5 and -.5 <= hit.y < SIZE-.5
                    and height(self.game.chapter, tile)==top):
                return tile
        return None

    def command(self, key):
        if self.paused or self.game.result or self.buttons[key]["state"] == DGG.DISABLED:
            return
        if key in TOWERS or (key=="rover" and self.game.chapter==2):
            self.selection = None if self.selection==key else key
            self.message_time = 0
        elif key=="worker" and self.game.recruit():
            self.set_message("일꾼이 채취에 합류했습니다.", "Worker assigned to mining.")
        elif key=="camera":
            self.mode = (self.mode+1)%len(VIEWS)
            self.aim()
        elif key=="night":
            self.game.start_night()
        elif key=="pause":
            self.paused = True
            self.show_modal()
        self.refresh()

    def set_message(self, korean, english):
        self.message = self.tr(korean, english)
        self.message_time = 2.3

    def click(self):
        if not self.selection or self.paused or self.game.result:
            return
        point = self.tile_under_mouse()
        if point is None:
            return
        if self.selection == "rover":
            self.game.drive(point)
        elif self.game.build(self.selection, point):
            self.set_message("포탑 건설 완료", "Turret constructed.")
        else:
            self.set_message("이 타일에는 건설할 수 없습니다.", "Cannot build on this tile.")
        self.refresh()

    def escape(self):
        if self.paused and not self.game.result:
            self.modal_action()
        elif self.selection:
            self.selection = None
        elif not self.game.result:
            self.command("pause")

    def show_modal(self):
        game = self.game
        if game.result:
            won = game.result=="win"
            self.modal_title["text"] = self.tr("임무 완료" if won else "임무 실패", "Mission complete" if won else "Mission failed")
            self.modal_text["text"] = self.tr(f"격퇴한 적 {game.kills}기 · 잔여 광물 {game.minerals}",
                                              f"{game.kills} hostiles defeated · {game.minerals} minerals")
            self.modal_main["text"] = self.tr("다음 챕터" if game.chapter<2 else "처음부터",
                                              "Next chapter" if game.chapter<2 else "New campaign")
            self.modal_main.show() if won else self.modal_main.hide()
        else:
            self.modal_title["text"] = self.tr("일시 정지", "Paused")
            self.modal_text["text"] = self.tr("수풀은 탐지를 막고 늪지는 이동을 늦춥니다.", "Brush conceals units. Swamps slow movement.")
            self.modal_main["text"] = self.tr("계속하기", "Resume")
            self.modal_main.show()
        self.modal.show()

    def modal_action(self):
        if self.game.result == "win":
            self.load_chapter((self.game.chapter+1)%len(MISSIONS))
        elif self.paused:
            self.paused = False
            self.modal.hide()
            self.refresh()

    def frame(self, task):
        dt = min(.05, ClockObject.getGlobalClock().getDt())
        if not self.paused and not self.game.result:
            self.game.tick(dt)
            if self.game.result:
                self.show_modal()
        self.message_time = max(0, self.message_time-dt)
        self.draw()
        self.refresh()
        point = self.tile_under_mouse() if self.selection and not self.paused and not self.game.result else None
        if point is None:
            self.cursor.hide()
        else:
            self.cursor.setPos(*point, height(self.game.chapter, point)+.025)
            self.cursor.show()
        return task.cont


if __name__ == "__main__":
    LastSignal().run()
