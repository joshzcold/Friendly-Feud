package party

import (
	"errors"
	"log"
	"os"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"gorm.io/gorm/logger"
)

// partyRoom is a room's row. State has everything except uploads, which are too big to rewrite after every move.
type partyRoom struct {
	Code       string `gorm:"primaryKey"`
	Game       string
	State      []byte
	LastActive int64 `gorm:"index"` // Unix seconds
	CreatedAt  time.Time
}

func (partyRoom) TableName() string { return "party_rooms" }

// partyUpload is what a host uploaded: their "pack", "logo" or "music".
type partyUpload struct {
	RoomCode string `gorm:"primaryKey"`
	Kind     string `gorm:"primaryKey"`
	MediaID  string
	Mime     string
	Data     []byte
	Size     int `gorm:"->;-:migration"` // only filled by load
}

func (partyUpload) TableName() string { return "party_uploads" }

type store struct{ db *gorm.DB }

func newStore(db *gorm.DB) (*store, error) {
	// Parameters stay out of the log, since they hold player tokens and whole uploads.
	db = db.Session(&gorm.Session{NewDB: true, Logger: logger.New(log.New(os.Stderr, "", log.LstdFlags), logger.Config{
		SlowThreshold: time.Second, LogLevel: logger.Warn, ParameterizedQueries: true, IgnoreRecordNotFoundError: true,
	})})
	if err := db.AutoMigrate(&partyRoom{}, &partyUpload{}); err != nil {
		return nil, err
	}
	return &store{db}, nil
}

// save writes a room together with the uploads that changed. An upload without data is deleted.
func (s *store) save(room partyRoom, uploads map[string]partyUpload) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		update := clause.OnConflict{Columns: []clause.Column{{Name: "code"}}, DoUpdates: clause.AssignmentColumns([]string{"game", "state", "last_active"})}
		if err := tx.Clauses(update).Create(&room).Error; err != nil {
			return err
		}
		for kind, upload := range uploads {
			if err := tx.Where("room_code = ? AND kind = ?", room.Code, kind).Delete(&partyUpload{}).Error; err != nil {
				return err
			}
			if upload.Data == nil {
				continue
			}
			upload.RoomCode, upload.Kind = room.Code, kind
			if err := tx.Create(&upload).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

// load leaves the data of logos and music in the database, where the media method reads it.
// It returns errNoRoom when there is no such room, and other errors when the database cannot tell.
func (s *store) load(code string) (partyRoom, map[string]partyUpload, error) {
	var room partyRoom
	uploads := map[string]partyUpload{}
	err := s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("code = ?", code).First(&room).Error; err != nil {
			return err
		}
		var rows []partyUpload
		if err := tx.Select("room_code, kind, media_id, mime, length(data) AS size, CASE WHEN kind = 'pack' THEN data END AS data").
			Where("room_code = ?", code).Find(&rows).Error; err != nil {
			return err
		}
		for _, row := range rows {
			uploads[row.Kind] = row
		}
		return nil
	})
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = errNoRoom
	}
	return room, uploads, err
}

// media returns errNoRoom when the upload is gone, for example because the host replaced it.
func (s *store) media(code, id string) ([]byte, error) {
	var upload partyUpload
	err := s.db.Select("data").Where("room_code = ? AND media_id = ?", code, id).Take(&upload).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = errNoRoom
	}
	return upload.Data, err
}

func (s *store) has(code string) (bool, error) {
	var found int64
	err := s.db.Model(&partyRoom{}).Where("code = ?", code).Count(&found).Error
	return found > 0, err
}

func (s *store) count() (int, error) {
	var total int64
	err := s.db.Model(&partyRoom{}).Count(&total).Error
	return int(total), err
}

func (s *store) delete(code string) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("room_code = ?", code).Delete(&partyUpload{}).Error; err != nil {
			return err
		}
		return tx.Where("code = ?", code).Delete(&partyRoom{}).Error
	})
}

func (s *store) deleteOlder(cutoff time.Time) error {
	return s.db.Transaction(func(tx *gorm.DB) error {
		old := tx.Model(&partyRoom{}).Select("code").Where("last_active < ?", cutoff.Unix())
		if err := tx.Where("room_code IN (?)", old).Delete(&partyUpload{}).Error; err != nil {
			return err
		}
		return tx.Where("last_active < ?", cutoff.Unix()).Delete(&partyRoom{}).Error
	})
}
