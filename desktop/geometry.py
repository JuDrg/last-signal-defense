"""Small procedural meshes, also used by the frozen Windows executable."""
from panda3d.core import (
    Geom, GeomNode, GeomTriangles, GeomVertexData, GeomVertexFormat, GeomVertexWriter, Vec3,
)


def mesh(name, faces):
    data = GeomVertexData(name, GeomVertexFormat.getV3n3(), Geom.UHStatic)
    vertices = GeomVertexWriter(data, "vertex")
    normals = GeomVertexWriter(data, "normal")
    triangles = GeomTriangles(Geom.UHStatic)
    offset = 0
    for face in faces:
        a, b, c = (Vec3(*p) for p in face[:3])
        normal = (b-a).cross(c-a)
        normal.normalize()
        for point in face:
            vertices.addData3(*point)
            normals.addData3(normal)
        for i in range(1, len(face)-1):
            triangles.addVertices(offset, offset+i, offset+i+1)
        offset += len(face)
    geometry = Geom(data)
    geometry.addPrimitive(triangles)
    node = GeomNode(name)
    node.addGeom(geometry)
    return node


def make_models():
    a = (-.5,-.5,-.5)
    b = (.5,-.5,-.5)
    c = (.5,.5,-.5)
    d = (-.5,.5,-.5)
    e = (-.5,-.5,.5)
    f = (.5,-.5,.5)
    g = (.5,.5,.5)
    h = (-.5,.5,.5)
    cube = mesh("cube", ((a,d,c,b), (e,f,g,h), (a,b,f,e), (b,c,g,f), (c,d,h,g), (d,a,e,h)))
    ring = ((.5,0,0), (0,.5,0), (-.5,0,0), (0,-.5,0))
    top, bottom = (0,0,.5), (0,0,-.5)
    facets = []
    for index, start in enumerate(ring):
        end = ring[(index+1) % len(ring)]
        facets.extend(((start,end,top), (end,start,bottom)))
    return {"box": cube, "sphere": mesh("rock", facets)}
