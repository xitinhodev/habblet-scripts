import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeRoomData } from '../src/room-data.js';

test('importacao de quarto rejeita listas e coordenadas corrompidas antes de substituir dados', () => {
    for (const data of [null, [], {}, { floorplan: 123 }, { floorplan: '00', floorFurni: null },
        { floorFurni: [null] }, { floorFurni: [{ key: 'S_1', x: '1', y: 1 }] },
        { floorFurni: [{ key: 'S_1', x: 1, y: 1, z: Infinity }] },
        { floorplan: '00', wallFurni: {} }, { wallFurni: [{ key: 'I_1' }] },
        { floorplan: '00', paint: null }, { floorplan: '00', hideWalls: 'false' }]) {
        assert.throws(() => normalizeRoomData(data), TypeError);
    }
});

test('quarto valido preserva altura negativa, Wireds e metadados; listas opcionais ficam vazias', () => {
    const floor = { key: 'S_1', id: 20, x: 1, y: 2, z: -3.25, dir: 4, stuffData: { color: 'ff0000' } };
    const input = { floorplan: '00\r00', floorFurni: [floor], wiredConfigs: [{ itemId: 20 }], isPixelArt: true };
    const result = normalizeRoomData(input, { roomId: 0, wallHeight: -1 });
    assert.deepEqual(result.floorFurni, [floor]);
    assert.notEqual(result.floorFurni, input.floorFurni);
    assert.deepEqual(result.wallFurni, []);
    assert.deepEqual(result.wiredConfigs, input.wiredConfigs);
    assert.equal(result.isPixelArt, true);
    assert.equal(result.wallHeight, -1);
});

test('quarto somente de parede e quarto vazio continuam sendo formatos validos', () => {
    const wall = { key: 'I_2', location: ':w=0,0 l=10,20 l' };
    assert.deepEqual(normalizeRoomData({ wallFurni: [wall] }).wallFurni, [wall]);
    assert.deepEqual(normalizeRoomData({ floorFurni: [] }).floorFurni, []);
});
