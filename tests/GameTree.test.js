const {test} = require('node:test')
const assert = require('node:assert/strict')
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

test('getSequence method', () => {
  let sequence1 = [...tree.getSequence(tree.root.id)]
  assert.deepEqual(sequence1, [tree.root, tree.get(id1)])

  let sequence2 = [...tree.getSequence(childId3)]
  assert.deepEqual(sequence2, [tree.get(childId3), tree.get(subChildId1)])

  assert.deepEqual([...tree.getSequence(null)], [])
})

test('mutation uses structural sharing', () => {
  let newTree = tree.mutate((draft) => {
    draft.updateProperty(childId1, 'MA', null)
  })

  let node = tree.get(childId2)
  let newNode = newTree.get(childId2)

  assert.equal(node, newNode)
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
  let nodes = [...tree.listNodes()]

  assert.equal(nodes.length, 6)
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

  assert.equal(height, 4)
  assert.equal(newTree.getHeight(), 5)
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

  assert.equal(hash, sameStructure.getStructureHash())
  assert.notEqual(hash, differentStructure.getStructureHash())
})

test('getHash method', () => {
  let hash = tree.getHash()

  let tree2 = tree.mutate((draft) => {
    draft.addToProperty(draft.root.id, 'MA', 'aa')
    draft.removeProperty(childId1, 'MA')
  })

  let tree3 = tree2.mutate((draft) => {
    draft.appendNode(draft.root.id, {})
  })

  assert.notEqual(hash, tree2.getStructureHash())
  assert.notEqual(hash, tree3.getStructureHash())
})
