const {test} = require('node:test')
const assert = require('node:assert/strict')
const GameTree = require('..')
const {tree, id1, childId1, childId2, childId3, subChildId1} = require('./data')

test('appendNode operation', () => {
  let newTree = tree.mutate((draft) => {
    draft.appendNode(childId2, {B: ['qq']})
  })

  assert.notEqual(newTree, tree)
  assert.deepEqual(tree.get(childId2).children, [])
  assert.equal(newTree.get(childId2).children.length, 1)
  assert.equal(newTree.get(childId2).children[0].parentId, childId2)
  assert.deepEqual(newTree.get(childId2).children[0].data, {B: ['qq']})
})

test('appendNode should merge nodes according to merge function', () => {
  let newId
  let newTree = tree.mutate((draft) => {
    newId = draft.appendNode(draft.root.id, {B: ['dd']})
    draft.UNSAFE_appendNodeWithId(draft.root.id, 'hello1', {B: ['dd']})
  })

  assert.equal(newId, id1)
  assert.equal(newTree.get('hello1'), newTree.get(id1))
  assert.equal([...newTree.listNodes()].length, [...tree.listNodes()].length)
})

test('appendNode should give the merged node the data the merger returns', () => {
  let combine = (node, data) =>
    node.data.B != null && data.B != null ? {...node.data, ...data} : null
  let ids = []

  let newTree = new GameTree({merger: combine}).mutate((draft) => {
    ids.push(draft.appendNode(draft.root.id, {B: ['dd'], C: ['first']}))
    ids.push(draft.appendNode(draft.root.id, {B: ['qq'], MA: ['dd']}))
    ids.push(draft.appendNode(draft.root.id, {W: ['dd']}))
  })

  assert.equal(ids[1], ids[0])
  assert.notEqual(ids[2], ids[0])
  assert.deepEqual(newTree.get(ids[0]).data, {
    B: ['qq'],
    C: ['first'],
    MA: ['dd'],
  })
  assert.deepEqual(newTree.get(ids[2]).data, {W: ['dd']})
  assert.equal(newTree.root.children.length, 2)
})

test('an alias from a merge should stay out of the tree the draft is based on', () => {
  let newTree = tree.mutate((draft) => {
    draft.UNSAFE_appendNodeWithId(draft.root.id, 'alias', {B: ['dd']})
  })

  let newerTree = newTree.mutate((draft) => {
    draft.addToProperty(childId1, 'MA', 'aa')
  })

  assert.equal(newTree.get('alias').id, id1)
  assert.equal(newerTree.get('alias').id, id1)
  assert.equal(tree.get('alias'), null)
})

test('a node can be addressed by its alias', () => {
  let results

  let newTree = tree.mutate((draft) => {
    // Merges with childId2
    draft.UNSAFE_appendNodeWithId(id1, 'alias', {W: ['qd']})

    let newId = draft.appendNode('alias', {B: ['aa']})

    results = [
      draft.get(newId).parentId,
      draft.shiftNode('alias', 'main'),
      draft.removeNode('alias'),
      draft.get('alias'),
      draft.get(childId2),
      draft.get(newId),
    ]
  })

  assert.deepEqual(results, [childId2, 0, true, null, null, null])
  assert.deepEqual(
    newTree.get(id1).children.map((x) => x.id),
    [childId1, childId3],
  )
})

test('appendNode should respect disableMerging option', () => {
  let newId
  let newTree = tree.mutate((draft) => {
    newId = draft.appendNode(draft.root.id, {B: ['dd']}, {disableMerging: true})
    draft.UNSAFE_appendNodeWithId(
      draft.root.id,
      'hello2',
      {B: ['dd']},
      {disableMerging: true},
    )
  })

  assert.notEqual(newId, id1)
  assert.notEqual(newTree.get('hello2'), newTree.get(id1))
  assert.notEqual([...newTree.listNodes()].length, [...tree.listNodes()].length)
})

test('appendNode should not adopt the data object it is given', () => {
  let data = {B: ['aa']}
  let mergedData = {B: ['dd']}
  let id

  let newTree = tree.mutate((draft) => {
    id = draft.appendNode(childId2, data)
    draft.updateProperty(id, 'C', ['comment'])

    // The merger of this tree returns the data it was given.
    draft.appendNode(draft.root.id, mergedData)
    draft.updateProperty(id1, 'C', ['comment'])
  })

  assert.deepEqual(data, {B: ['aa']})
  assert.deepEqual(mergedData, {B: ['dd']})
  assert.deepEqual(newTree.get(id).data, {B: ['aa'], C: ['comment']})
  assert.deepEqual(newTree.get(id1).data, {B: ['dd'], C: ['comment']})
})

test('merging should not write into the tree the draft is based on', () => {
  let id
  let base = new GameTree({merger: (node) => node.data}).mutate((draft) => {
    id = draft.appendNode(draft.root.id, {B: ['dd']})
  })

  let newTree = base.mutate((draft) => {
    draft.appendNode(draft.root.id, {B: ['dd']})
    draft.updateProperty(id, 'C', ['comment'])
  })

  assert.deepEqual(base.get(id).data, {B: ['dd']})
  assert.deepEqual(newTree.get(id).data, {B: ['dd'], C: ['comment']})
})

test('removeNode operation', () => {
  let newTree = tree.mutate((draft) => {
    draft.removeNode(childId2)
  })

  assert.notEqual(newTree, tree)
  assert.equal(newTree.get(childId2), null)
  assert.equal(newTree.get(id1).children[0].id, childId1)
})

test('removeNode should remove all children', () => {
  let newTree = tree.mutate((draft) => {
    draft.removeNode(id1)
  })

  assert.equal(newTree.get(childId1), null)
  assert.equal(newTree.get(childId2), null)
})

test('removeNode should make the whole subtree unreachable', () => {
  let results

  let newTree = tree.mutate((draft) => {
    // One descendant has been fetched before the removal, the others haven't.
    draft.get(childId3)
    draft.removeNode(id1)

    results = [
      draft.get(id1),
      draft.get(childId3),
      draft.get(subChildId1),
      draft.appendNode(childId2, {B: ['aa']}),
      draft.addToProperty(subChildId1, 'MA', 'aa'),
      draft.removeNode(childId1),
      draft.shiftNode(childId2, 'left'),
      draft.makeRoot(childId3),
    ]
  })

  assert.deepEqual(results, [null, null, null, null, false, false, null, false])
  assert.deepEqual(
    [...newTree.listNodes()].map((node) => node.id),
    [tree.root.id],
  )

  for (let id of [id1, childId1, childId2, childId3, subChildId1]) {
    assert.equal(newTree.get(id), null)
    assert.notEqual(tree.get(id), null)
  }
})

test('removeNode should throw when removing root node', () => {
  assert.throws(() => {
    tree.mutate((draft) => {
      draft.removeNode(draft.root.id)
    })
  })
})

test('shiftNode operation', () => {
  let newTree = tree.mutate((draft) => {
    draft.shiftNode(childId3, 'left')
  })

  assert.notEqual(newTree, tree)
  assert.deepEqual(
    newTree.get(id1).children.map((x) => x.id),
    [childId1, childId3, childId2],
  )

  newTree = newTree.mutate((draft) => {
    draft.shiftNode(childId1, 'right')
  })

  assert.deepEqual(
    newTree.get(id1).children.map((x) => x.id),
    [childId3, childId1, childId2],
  )

  newTree = newTree.mutate((draft) => {
    draft.shiftNode(childId2, 'main')
  })

  assert.deepEqual(
    newTree.get(id1).children.map((x) => x.id),
    [childId2, childId3, childId1],
  )
})

test('shiftNode should not move nodes out of bounds', () => {
  let newTree = tree.mutate((draft) => {
    draft.shiftNode(childId1, 'left')
    draft.shiftNode(childId3, 'right')
  })

  assert.deepEqual(
    newTree.get(id1).children.map((x) => x.id),
    [childId1, childId2, childId3],
  )
})

test('shiftNode should return the new index', () => {
  let results

  tree.mutate((draft) => {
    results = [
      draft.shiftNode(childId1, 'left'),
      draft.shiftNode(childId1, 'right'),
      draft.shiftNode(childId1, 'right'),
      draft.shiftNode(childId1, 'right'),
      draft.shiftNode(childId1, 'main'),
      draft.shiftNode(tree.root.id, 'left'),
      draft.shiftNode('missing', 'left'),
    ]
  })

  assert.deepEqual(results, [0, 1, 2, 2, 0, null, null])
})

test('makeRoot operation', () => {
  let newTree = tree.mutate((draft) => {
    draft.makeRoot(id1)
  })

  assert.notEqual(newTree, tree)
  assert.equal(newTree.get(tree.root.id), null)
  assert.deepEqual(newTree.root, {...tree.get(id1), parentId: null})
  assert.equal(newTree.root.parentId, null)
})

test('makeRoot should make the nodes outside the new root unreachable', () => {
  let results

  let newTree = tree.mutate((draft) => {
    draft.get(childId1)
    draft.makeRoot(childId3)

    results = [
      draft.get(tree.root.id),
      draft.get(id1),
      draft.get(childId1),
      draft.get(childId2),
      draft.appendNode(id1, {B: ['aa']}),
      draft.addToProperty(childId2, 'MA', 'aa'),
      draft.get(childId3) === draft.root,
      draft.get(subChildId1).parentId,
    ]
  })

  assert.deepEqual(results, [
    null,
    null,
    null,
    null,
    null,
    false,
    true,
    childId3,
  ])
  assert.deepEqual(
    [...newTree.listNodes()].map((node) => node.id),
    [childId3, subChildId1],
  )
})

test('addToProperty operation', () => {
  let newTree = tree.mutate((draft) => {
    draft.addToProperty(id1, 'C', 'Hello World!')
  })

  assert.notEqual(newTree, tree)
  assert.deepEqual(newTree.get(id1).data, {B: ['dd'], C: ['Hello World!']})

  let newTree2 = newTree.mutate((draft) => {
    draft.addToProperty(id1, 'C', 'Test 2')
  })

  assert.deepEqual(newTree.get(id1).data, {B: ['dd'], C: ['Hello World!']})
  assert.deepEqual(newTree2.get(id1).data, {
    B: ['dd'],
    C: ['Hello World!', 'Test 2'],
  })
})

test('addToProperty should not add existing values', () => {
  let newTree = tree.mutate((draft) => {
    draft.addToProperty(id1, 'B', 'dd')
  })

  assert.deepEqual(newTree.get(id1).data, {B: ['dd']})
})

test('removeFromProperty operation', () => {
  assert.deepEqual(tree.get(childId1).data.MA, ['qd', 'qq'])

  let newTree = tree.mutate((draft) => {
    draft.removeFromProperty(childId1, 'MA', 'qq')
  })

  assert.deepEqual(tree.get(childId1).data.MA, ['qd', 'qq'])
  assert.deepEqual(newTree.get(childId1).data.MA, ['qd'])
})

test('removeFromProperty should remove property entirely when no values are left', () => {
  let newTree = tree.mutate((draft) => {
    draft.removeFromProperty(childId1, 'W', 'dq')
  })

  assert.ok(!('W' in newTree.get(childId1).data))
})

test('removeFromProperty should ignore values that do not exist', () => {
  let newTree = tree.mutate((draft) => {
    draft.removeFromProperty(childId1, 'W', 'dd')
  })

  assert.deepEqual(newTree.get(childId1).data.W, ['dq'])
})

test('updateProperty operation', () => {
  let values = ['dd', 'ee']
  let newTree = tree.mutate((draft) => {
    draft.updateProperty(childId1, 'MA', values)
  })

  assert.notEqual(newTree, tree)
  assert.deepEqual(tree.get(childId1).data.MA, ['qd', 'qq'])
  assert.equal(newTree.get(childId1).data.MA, values)
})

test('updateProperty should remove property entirely when values is null or empty', () => {
  let newTree = tree.mutate((draft) => {
    draft.updateProperty(childId1, 'MA', [])
  })

  assert.ok(!('MA' in newTree.get(childId1).data))

  newTree = tree.mutate((draft) => {
    draft.updateProperty(childId1, 'MA', null)
  })

  assert.ok(!('MA' in newTree.get(childId1).data))
})
