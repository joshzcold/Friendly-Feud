package party

import (
	"io"
	"sync"
)

const (
	maxRooms = 2000
	// Uploads of all rooms together, including the ones still arriving.
	maxUploadBytes = 512 << 20
)

// quota limits the memory that uploads may use, since anyone can host a room. A nil quota has no limit.
type quota struct {
	mu        sync.Mutex
	used, max int
}

// take changes what is in use by n bytes. Giving back always works.
func (q *quota) take(n int) error {
	if q == nil {
		return nil
	}
	q.mu.Lock()
	defer q.mu.Unlock()
	if n > 0 && q.used+n > q.max {
		return errServerFull
	}
	q.used += n
	return nil
}

// readWithin reads a message that counts towards the quota beyond its first maxMessageSize bytes.
// The caller gives back the returned number of bytes when it is done with the message.
func (q *quota) readWithin(message io.Reader) (data []byte, taken int, err error) {
	data, err = io.ReadAll(io.LimitReader(message, maxMessageSize))
	if err != nil || len(data) < maxMessageSize {
		return data, 0, err
	}
	chunk := make([]byte, 64<<10)
	for {
		n, err := message.Read(chunk)
		if n > 0 {
			if full := q.take(n); full != nil {
				q.take(-taken)
				if _, err := io.Copy(io.Discard, message); err != nil {
					return nil, 0, err
				}
				return nil, 0, errServerFull
			}
			taken += n
			data = append(data, chunk[:n]...)
		}
		if err == io.EOF {
			return data, taken, nil
		}
		if err != nil {
			q.take(-taken)
			return nil, 0, err
		}
	}
}

// hold records how many bytes the room keeps for one kind of upload, replacing what that kind used before.
func (r *Room) hold(kind string, n int) error {
	if err := r.quota.take(n - r.held[kind]); err != nil {
		return err
	}
	if r.held == nil {
		r.held = map[string]int{}
	}
	r.held[kind] = n
	return nil
}
