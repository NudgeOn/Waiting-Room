// SPDX-License-Identifier: Apache-2.0
package localcontrol

// ValidOwnerPassword keeps Docker's password-file handling lossless. Runtime
// credentials remain generated 64-character hex strings and a separate role.
func ValidOwnerPassword(password string) bool {
	if len(password) < 16 || len(password) > 128 {
		return false
	}
	for _, c := range password {
		if c < '!' || c > '~' {
			return false
		}
	}
	return true
}
