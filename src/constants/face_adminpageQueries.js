


module.exports = {
  GET_ALL_FACES: "SELECT * FROM face_data",

  GET_LAST_PUNCH:
    "SELECT * FROM emp_attendence WHERE employee_id = ? ORDER BY punch_id DESC LIMIT 1",

  GET_TODAYS_PUNCHES: `
    SELECT
      ea.punch_id,
      ea.employee_id,
      CONCAT_WS(' ', e.first_name, e.last_name) AS employee_name,
      ep.photo_url,
      ea.punch_status,
      DATE_FORMAT(ea.punchin_time, '%h:%i %p') AS punchin_time,
      DATE_FORMAT(ea.punchout_time, '%h:%i %p') AS punchout_time
    FROM emp_attendence ea
    JOIN employees e ON e.employee_id = ea.employee_id
    LEFT JOIN employee_personal ep ON ep.employee_id = ea.employee_id
    WHERE DATE(ea.punchin_time) = CURDATE()
       OR DATE(ea.punchout_time) = CURDATE()
    ORDER BY ea.punchin_time DESC, ea.punch_id DESC
  `,

  INSERT_PUNCH_IN: `
    INSERT INTO emp_attendence 
    (employee_id, punch_status, punchin_time, punchin_device, punchin_location, punchmode)
    VALUES (?, 'Punch In', ?, ?, ?, 'Manual')
  `,

  UPDATE_PUNCH_OUT: `
    UPDATE emp_attendence
    SET 
      punch_status = 'Punch Out',
      punchout_time = ?,
      punchout_device = ?,
      punchout_location = ?,
      punchmode = 'Manual'
    WHERE punch_id = ?
  `,
};