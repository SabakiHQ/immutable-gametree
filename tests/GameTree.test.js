const {test} = require('node:test')
const assert = require('node:assert/strict')
const GameTree = require('..')
const {tree, id1, childId1, childId2, childId3, subChildId1} = require('./data')

test('get method', () => {
  let node = tree.get(subChildId1)
  let parent = tree.get(childId3)

  assert.deepEqual(node, {
    id: subChildId1,
    data: {B: ['dq']},
    parentId: childId3,
    children: [],
  })

  assert.equal(parent.children[0], node)
})

test('get should compare ids strictly, whatever is cached', () => {
  let copy = () => new GameTree({root: JSON.parse(JSON.stringify(tree.root))})
  let [cold, warm] = [copy(), copy()]

  assert.equal(cold.get(String(id1)), null)
  assert.equal(cold.get(id1).id, id1)

  assert.equal(warm.get(id1).id, id1)
  assert.equal(warm.get(String(id1)), null)
  assert.equal(warm.get(id1).id, id1)
})

test('ids can be named like the properties of an object', () => {
  let ids = ['constructor', 'toString', '__proto__', 'hasOwnProperty']
  let special = new GameTree({getId: () => ids[0], root: {id: 'root'}})
  let newId

  let newTree = special.mutate((draft) => {
    newId = draft.appendNode('root', {C: [ids[0]]})

    for (let id of ids.slice(1)) {
      draft.UNSAFE_appendNodeWithId(newId, id, {C: [id]})
    }
  })

  let cold = new GameTree({root: JSON.parse(JSON.stringify(newTree.root))})

  assert.equal(newId, ids[0])
  assert.equal(special.get(ids[0]), null)

  for (let id of ids) {
    assert.deepEqual(newTree.get(id).data, {C: [id]})
    assert.deepEqual(cold.get(id).data, {C: [id]})
  }
})

test('getSequence method', () => {
  let sequence1 = [...tree.getSequence(tree.root.id)]
  assert.deepEqual(sequence1, [tree.root, tree.get(id1)])

  let sequence2 = [...tree.getSequence(childId3)]
  assert.deepEqual(sequence2, [tree.get(childId3), tree.get(subChildId1)])

  assert.deepEqual([...tree.getSequence(null)], [])
})

test('a mutation that does nothing should return the same tree', () => {
  assert.equal(
    tree.mutate((draft) => {}),
    tree,
  )
})

test('mutation uses structural sharing', () => {
  let newTree = tree.mutate((draft) => {
    draft.updateProperty(childId1, 'MA', null)
  })

  let node = tree.get(childId2)
  let newNode = newTree.get(childId2)

  assert.equal(node, newNode)
})

test('the root of a mutated tree should be the node that get returns', () => {
  let newTree = tree.mutate((draft) => {
    draft.addToProperty(childId1, 'MA', 'aa')
  })

  let subtree = tree.mutate((draft) => {
    draft.makeRoot(childId3)
  })

  assert.equal(newTree.get(newTree.root.id), newTree.root)
  assert.equal(newTree.navigate(id1, -1, {}), newTree.root)
  assert.equal(subtree.get(childId3), subtree.root)
})

test('mutate should not use up ids', () => {
  let calls = 0
  let counted = new GameTree({getId: () => calls++})

  let newTree = counted
    .mutate((draft) => {
      draft.addToProperty(draft.root.id, 'MA', 'aa')
    })
    .mutate((draft) => {
      draft.appendNode(draft.root.id, {})
    })

  assert.equal(calls, 2)
  assert.deepEqual(
    [...newTree.listNodes()].map((node) => node.id),
    [0, 1],
  )
})

test('default ids should not collide with the ids of a given root', () => {
  let copy = new GameTree({root: JSON.parse(JSON.stringify(tree.root))})
  let ids = [...copy.listNodes()].map((node) => node.id)
  let newIds = []

  copy.mutate((draft) => {
    newIds.push(draft.appendNode(draft.root.id, {}))
    newIds.push(draft.appendNode(draft.root.id, {}))
  })

  assert.deepEqual(newIds, [Math.max(...ids) + 1, Math.max(...ids) + 2])
  assert.equal(new GameTree().root.id, 0)
  assert.equal(new GameTree({root: {data: {SZ: ['9']}}}).root.id, 0)
  assert.equal(
    new GameTree({root: {children: [{id: 4.5, children: []}]}}).root.id,
    5,
  )
  assert.equal(new GameTree({root: {id: 'a', children: []}}).getId(), 0)
})

test('navigate method', () => {
  assert.equal(tree.navigate(tree.root.id, 1, {}).id, id1)
  assert.equal(tree.navigate(id1, -1, {}).id, tree.root.id)
  assert.equal(tree.navigate(id1, 1, {}).id, childId1)
  assert.equal(tree.navigate(id1, 1, {[id1]: childId2}).id, childId2)
  assert.equal(tree.navigate('not found', 1, {}), null)
})

test('navigate multiple steps ahead or behind', () => {
  assert.equal(tree.navigate(childId2, -2, {}).id, tree.root.id)
  assert.equal(
    tree.navigate(tree.root.id, 3, {[id1]: childId3}).id,
    subChildId1,
  )
  assert.equal(tree.navigate(tree.root.id, 4, {[id1]: childId3}), null)
  assert.equal(tree.navigate(tree.root.id, -4, {[id1]: childId3}), null)
})

test('listNodes method', () => {
  assert.deepEqual(
    [...tree.listNodes()].map((node) => node.id),
    [tree.root.id, id1, childId1, childId2, childId3, subChildId1],
  )

  for (let node of tree.listNodes()) {
    assert.equal(node, tree.get(node.id))
  }
})

test('listNodesHorizontally method', () => {
  let list = [
    tree.root,
    tree.get(id1),
    tree.get(childId1),
    tree.get(childId2),
    tree.get(childId3),
    tree.get(subChildId1),
  ]

  assert.deepEqual([...tree.listNodesHorizontally(tree.root.id, 1)], list)
  assert.deepEqual(
    [...tree.listNodesHorizontally(tree.root.id, -1)],
    [tree.root],
  )
  assert.deepEqual(
    [...tree.listNodesHorizontally(childId3, -1)],
    list.slice(0, 5).reverse(),
  )
  assert.deepEqual(
    [...tree.listNodesHorizontally(subChildId1, -1)],
    list.slice().reverse(),
  )
  assert.deepEqual([...tree.listNodesHorizontally(null, 1)], [])
})

test('listNodesVertically method', () => {
  assert.deepEqual(
    [...tree.listNodesVertically(tree.root.id, 1, {})],
    [tree.root, tree.get(id1), tree.get(childId1)],
  )
  assert.deepEqual(
    [...tree.listNodesVertically(tree.root.id, -1, {})],
    [tree.root],
  )
  assert.deepEqual(
    [...tree.listNodesVertically(tree.root.id, 1, {[id1]: childId3})],
    [tree.root, tree.get(id1), tree.get(childId3), tree.get(subChildId1)],
  )
  assert.deepEqual(
    [...tree.listNodesVertically(childId3, -1, {})],
    [tree.get(childId3), tree.get(id1), tree.root],
  )
  assert.deepEqual(
    [...tree.listNodesVertically(subChildId1, -1)],
    [tree.get(subChildId1), tree.get(childId3), tree.get(id1), tree.root],
  )
  assert.deepEqual([...tree.listNodesVertically(null, 1)], [])
})

test('listCurrentNodes method', () => {
  assert.deepEqual(
    [...tree.listCurrentNodes({})],
    [tree.root, tree.get(id1), tree.get(childId1)],
  )

  assert.deepEqual(
    [...tree.listCurrentNodes({[id1]: childId3})],
    [tree.root, tree.get(id1), tree.get(childId3), tree.get(subChildId1)],
  )
})

test('getLevel method', () => {
  assert.equal(tree.getLevel(tree.root.id), 0)
  assert.equal(tree.getLevel(id1), 1)
  assert.equal(tree.getLevel(childId2), 2)
  assert.equal(tree.getLevel(subChildId1), 3)
})

test('getLevel should return null if node is not found', () => {
  assert.equal(tree.getLevel('not found'), null)
})

test('getSection method', () => {
  assert.deepEqual([...tree.getSection(-1)], [])
  assert.deepEqual([...tree.getSection(0)], [tree.root])
  assert.deepEqual(
    [...tree.getSection(2)],
    [tree.get(childId1), tree.get(childId2), tree.get(childId3)],
  )
  assert.deepEqual([...tree.getSection(3)], [tree.get(subChildId1)])
  assert.deepEqual([...tree.getSection(4)], [])
})

test('getCurrentHeight method', () => {
  assert.equal(tree.getCurrentHeight({}), 3)
  assert.equal(tree.getCurrentHeight({[id1]: childId3}), 4)
})

test('onCurrentLine method', () => {
  assert.equal(tree.onCurrentLine(tree.root.id, {}), true)
  assert.equal(tree.onCurrentLine(childId1, {}), true)
  assert.equal(tree.onCurrentLine(childId2, {}), false)
  assert.equal(tree.onMainLine(subChildId1), false)
  assert.equal(tree.onCurrentLine(subChildId1, {[id1]: childId2}), false)
  assert.equal(tree.onCurrentLine(subChildId1, {[id1]: childId3}), true)
  assert.equal(tree.onCurrentLine(childId1, {[id1]: childId2}), false)
})

test('onCurrentLine and onMainLine should be false for nodes that are not in the tree', () => {
  let newTree = tree.mutate((draft) => {
    draft.removeNode(childId1)
  })

  assert.equal(tree.onMainLine(childId1), true)
  assert.equal(newTree.onMainLine(childId1), false)
  assert.equal(newTree.onCurrentLine(childId1, {[id1]: childId1}), false)
  assert.equal(tree.onCurrentLine('missing', {}), false)
  assert.equal(tree.onMainLine(null), false)
})

test('getHeight method', () => {
  let height = tree.getHeight()
  let newTree = tree.mutate((draft) => {
    draft.appendNode(subChildId1, {})
  })

  let lowerTree = tree.mutate((draft) => {
    draft.removeNode(subChildId1)
  })

  assert.equal(height, 4)
  assert.equal(newTree.getHeight(), 5)
  assert.equal(lowerTree.getHeight(), 3)
})

test('a long line should not exhaust the stack', () => {
  let length = 20000
  let last

  let line = new GameTree().mutate((draft) => {
    last = draft.root.id

    for (let i = 0; i < length; i++) {
      last = draft.appendNode(last, {B: ['dd']})
    }
  })

  let cold = new GameTree({root: line.root})

  assert.equal(cold.get(last).id, last)
  assert.equal(cold.getHeight(), length + 1)
  assert.equal(cold.getHash(), line.getHash())
  assert.notEqual(cold.getHash(), cold.getStructureHash())
  assert.equal([...line.listNodes()].length, length + 1)
  assert.deepEqual([...line.getSection(length)], [line.get(last)])
  assert.equal(line.navigate(line.root.id, length, {}), line.get(last))
  assert.equal(line.navigate(last, -length, {}), line.root)

  let longer = line.mutate((draft) => {
    draft.appendNode(last, {W: ['qq']})
  })

  assert.equal(longer.getHeight(), length + 2)
  assert.equal(longer.get(last).children.length, 1)
  assert.equal(line.get(last).children.length, 0)
})

test('getStructureHash method', () => {
  let hash = tree.getStructureHash()

  let sameStructure = tree.mutate((draft) => {
    draft.addToProperty(draft.root.id, 'MA', 'aa')
    draft.removeProperty(childId1, 'MA')
  })

  let differentStructure = sameStructure.mutate((draft) => {
    draft.appendNode(draft.root.id, {})
  })

  let shifted = tree.mutate((draft) => {
    draft.shiftNode(childId3, 'main')
  })

  assert.equal(hash, '4005373316')
  assert.equal(hash, sameStructure.getStructureHash())
  assert.notEqual(hash, differentStructure.getStructureHash())
  let removed = tree.mutate((draft) => {
    draft.removeNode(childId2)
  })

  assert.notEqual(hash, shifted.getStructureHash())
  assert.notEqual(hash, removed.getStructureHash())
})

test('getHash method', () => {
  let changed = tree.mutate((draft) => {
    draft.addToProperty(childId2, 'MA', 'aa')
  })

  let changedBack = changed.mutate((draft) => {
    draft.removeFromProperty(childId2, 'MA', 'aa')
  })

  let appended = tree.mutate((draft) => {
    draft.appendNode(childId2, {})
  })

  let shifted = tree.mutate((draft) => {
    draft.shiftNode(childId3, 'main')
  })

  assert.equal(tree.getHash(), '2094562270')
  assert.notEqual(changed.getHash(), tree.getHash())
  assert.equal(changedBack.getHash(), tree.getHash())
  assert.notEqual(appended.getHash(), tree.getHash())
  assert.notEqual(shifted.getHash(), tree.getHash())
})

test('getHash should not depend on the ids', () => {
  let copy = new GameTree({
    getId: (
      (id) => () =>
        id++
    )(100),
  }).mutate((draft) => {
    let id = draft.appendNode(draft.root.id, tree.get(id1).data)

    for (let child of tree.get(id1).children) {
      let childId = draft.appendNode(id, child.data)
      for (let subChild of child.children)
        draft.appendNode(childId, subChild.data)
    }
  })

  assert.equal(copy.getHash(), tree.getHash())
  assert.notEqual(copy.getStructureHash(), tree.getStructureHash())
})
