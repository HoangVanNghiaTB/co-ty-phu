import { Quaternion, Vector3 } from 'three';

// Thứ tự mặt trùng thứ tự vật liệu của BoxGeometry: +x -x +y -y +z -z.
export const FACE_VALUES = [1, 6, 2, 5, 3, 4];
const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
  .map((n) => new Vector3(...n));
const UP = new Vector3(0, 1, 0);

/** Góc xoay để mặt `value` ngửa lên trên, cộng thêm góc xoay ngang `yaw`. */
export function quaternionFor(value, yaw = 0) {
  const q = new Quaternion().setFromUnitVectors(NORMALS[FACE_VALUES.indexOf(value)], UP);
  return q.premultiply(new Quaternion().setFromAxisAngle(UP, yaw));
}

/** Đọc mặt đang ngửa lên của xúc xắc. */
export function topValue(quaternion) {
  const heights = NORMALS.map((n) => n.clone().applyQuaternion(quaternion).y);
  return FACE_VALUES[heights.indexOf(Math.max(...heights))];
}
