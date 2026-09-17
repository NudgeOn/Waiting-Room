// SPDX-License-Identifier: Apache-2.0
package localcontrol

import (
	"strings"
	"testing"
)

func TestOwnerPasswordFileInput(t *testing.T) {
	for _, password := range []string{strings.Repeat("a", 16), strings.Repeat("a", 128), "Fixture:/@?&$!password"} {
		if !ValidOwnerPassword(password) {
			t.Fatal("valid password rejected")
		}
	}
	for _, password := range []string{"short", strings.Repeat("a", 129), strings.Repeat("a", 16) + "\n", " leading-whitespace", "한글비밀번호123456789"} {
		if ValidOwnerPassword(password) {
			t.Fatal("invalid password accepted")
		}
	}
}
